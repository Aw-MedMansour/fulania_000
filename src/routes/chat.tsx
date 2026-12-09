import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Send, Sparkles, Loader2, Check, ChevronDown, Languages, Globe, Paperclip, X, FileText, Image as ImageIcon, ChevronRight, Plus, Camera, Search, Telescope, Copy, Volume2, ThumbsUp, ThumbsDown, Share, MoreHorizontal } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { supabase } from "@/integrations/supabase/client";
import { LANGUAGES, DIALECTS, useLanguage, getCurrentLang, tFor, type Lang, type Dialect } from "@/hooks/use-language";
import { useAuth } from "@/hooks/use-auth";
import { useChatQuota, CHAT_FUNCTION_URL, getGuestTicket } from "@/hooks/use-chat-quota";
import { canSendMessage, quotaKind, quotaCopy } from "@/lib/chat-quota";
import { useIsMobile } from "@/hooks/use-mobile";
import { ChatSidebar, SidebarToggle } from "@/components/chat-sidebar";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { PageNav } from "@/components/page-nav";

type Source = { title: string; url: string };
type Attachment = { name: string; mimeType: string; dataBase64: string; previewUrl?: string };

export const Route = createFileRoute("/chat")({
  head: () => {
    const l = getCurrentLang();
    return {
      meta: [
        { title: tFor(l, "seo./chat.title") },
        { name: "description", content: tFor(l, "seo./chat.desc") },
        { property: "og:title", content: tFor(l, "seo./chat.title") },
        { property: "og:description", content: tFor(l, "seo./chat.desc") },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        { property: "og:url", content: "https://www.fulania.com/chat" },
      ],
    };
  },
  component: ChatPage,
});

type Msg = { role: "user" | "assistant"; content: string; sources?: Source[] };

const MAX_ATTACHMENTS = 5;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const ACCEPT = "image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = reader.result as string;
      const comma = res.indexOf(",");
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function ChatPage() {
  const { t, lang: siteLang, setLang, dialect, setDialect } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const { quota, setQuota, refresh: refreshQuota } = useChatQuota(user?.id, authLoading);
  const copy = quotaCopy[siteLang];
  const navigate = useNavigate();
  useEffect(() => {
    if (!authLoading && !user) void navigate({ to: "/auth", search: { next: "/chat" }, replace: true });
  }, [authLoading, user, navigate]);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [webSearch, setWebSearch] = useState(false);
  const [deepSearch, setDeepSearch] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [plusOpen, setPlusOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [convRefreshKey, setConvRefreshKey] = useState(0);
  const plusRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Chat language IS the global site language — single source of truth.
  const chatLang = siteLang;
  const setChatLang = setLang;

  // Load conversation messages when switching conversations
  async function loadConversation(id: string) {
    setConversationId(id);
    const { data } = await supabase
      .from("chat_messages")
      .select("role, content, sources")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true });
    setMessages(
      ((data ?? []) as { role: "user" | "assistant"; content: string; sources: Source[] | null }[])
        .map((m) => ({ role: m.role, content: m.content, sources: m.sources ?? undefined })),
    );
    setError(null);
  }

  function startNewConversation() {
    setConversationId(null);
    setMessages([]);
    setError(null);
  }

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
  }, [input]);

  // Prefill from external triggers (e.g. Janngude « Aide » button on a flashcard)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const pre = sessionStorage.getItem("fulania.chat.prefill");
      if (pre) {
        setInput(pre);
        sessionStorage.removeItem("fulania.chat.prefill");
        setTimeout(() => textareaRef.current?.focus(), 50);
      }
    } catch { /* ignore */ }
  }, []);

  // Close (+) menu on outside click
  useEffect(() => {
    if (!plusOpen) return;
    const onClick = (e: MouseEvent) => {
      if (plusRef.current && !plusRef.current.contains(e.target as Node)) setPlusOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [plusOpen]);

  const suggestions = useMemo(() => [
    t("chat.sug1"), t("chat.sug2"), t("chat.sug3"), t("chat.sug4"),
  ], [t]);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const remaining = MAX_ATTACHMENTS - attachments.length;
    const list = Array.from(files).slice(0, remaining);
    const added: Attachment[] = [];
    for (const f of list) {
      if (f.size > MAX_FILE_BYTES) { setError(t("chat.fileTooBig").replace("{name}", f.name)); continue; }
      try {
        const dataBase64 = await fileToBase64(f);
        const previewUrl = f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined;
        added.push({ name: f.name, mimeType: f.type || "application/octet-stream", dataBase64, previewUrl });
      } catch { /* ignore */ }
    }
    if (added.length) setAttachments((a) => [...a, ...added]);
  }

  function removeAttachment(i: number) {
    setAttachments((a) => {
      const copy = [...a];
      const [removed] = copy.splice(i, 1);
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
      return copy;
    });
  }

  async function send(text: string) {
    const content = text.trim();
    if ((!content && attachments.length === 0) || loading || authLoading) return;
    setError(null);

    const kind = quotaKind(webSearch, deepSearch);
    if (quota && !canSendMessage(quota.counts, quota.limits, kind)) {
      setError(user ? copy.memberExhausted : copy.exhausted);
      return;
    }

    setLoading(true);
    const { data: { session: current } } = await supabase.auth.getSession();
    const userContent = content || (attachments.length ? t("chat.attachOnly") : "");
    const next: Msg[] = [...messages, { role: "user", content: userContent }];
    setMessages(next);
    setInput("");
    const sentAttachments = attachments;
    setAttachments([]);
    setLoading(true);

    // Persist user msg + ensure conversation for authenticated users
    let convId = conversationId;
    if (user) {
      if (!convId) {
        const title = (content || "Pièce jointe").slice(0, 60);
        const { data: conv } = await supabase
          .from("chat_conversations")
          .insert({ user_id: user.id, title })
          .select("id")
          .single();
        if (conv) {
          convId = conv.id;
          setConversationId(convId);
          setConvRefreshKey((k) => k + 1);
        }
      }
      if (convId) {
        await supabase.from("chat_messages").insert({
          conversation_id: convId,
          user_id: user.id,
          role: "user",
          content: userContent,
        });
      }
    }


    try {
      const payloadAttachments = sentAttachments.map((a) => ({
        name: a.name, mimeType: a.mimeType, dataBase64: a.dataBase64,
      }));
      const resp = await fetch(CHAT_FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(current?.access_token ? { Authorization: `Bearer ${current.access_token}` } : {}),
        },
        body: JSON.stringify({
          guestToken: getGuestTicket(),
          messages: next.slice(-20).map(({ role, content }) => ({ role, content })),
          lang: chatLang,
          dialect,
          webSearch: webSearch || deepSearch,
          deepSearch,
          attachments: payloadAttachments,
        }),
      });

      if (!resp.ok || !resp.body) {
        const errJson = await resp.json().catch(() => ({ error: "Erreur" }));
        if (errJson.quota) setQuota(errJson.quota);
        if (errJson.code === "quota_exhausted") {
          throw new Error(current ? copy.memberExhausted : copy.exhausted);
        }
        throw new Error(errJson.error || `HTTP ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let assistant = "";
      let sources: Source[] | undefined;
      setMessages((m) => [...m, { role: "assistant", content: "" }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6).trim();
          if (data === "[DONE]") continue;
          try {
            const parsed = JSON.parse(data);
            if (Array.isArray(parsed.sources)) {
              sources = parsed.sources;
              setMessages((m) => {
                const copy = [...m];
                copy[copy.length - 1] = { ...copy[copy.length - 1], sources };
                return copy;
              });
              continue;
            }
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              assistant += delta;
              setMessages((m) => {
                const copy = [...m];
                copy[copy.length - 1] = { role: "assistant", content: assistant, sources };
                return copy;
              });
            }
          } catch { /* ignore */ }
        }
      }

      if (user && convId && assistant) {
        await supabase.from("chat_messages").insert({
          conversation_id: convId,
          user_id: user.id,
          role: "assistant",
          content: assistant,
          sources: sources ?? null,
        });
        await supabase
          .from("chat_conversations")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", convId);
        setConvRefreshKey((k) => k + 1);
      }
    } catch (e) {
      setError((e as Error).message);
      setMessages((m) => m.slice(0, -1));
    } finally {
      setLoading(false);
      void refreshQuota().catch(() => {});
    }
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-background">
      <ChatSidebar
        user={user}
        open={sidebarOpen}
        onOpenChange={setSidebarOpen}
        activeId={conversationId}
        onSelect={loadConversation}
        onNew={startNewConversation}
        refreshKey={convRefreshKey}
      />

      {/* Header */}
      <header className="flex-none border-b border-border bg-background">
        <div className="mx-auto grid h-16 max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarToggle onClick={() => setSidebarOpen(true)} />
            <Link to="/" className="min-w-0" aria-label="FulanIA"><BrandLogo className="[&_.brand-symbol]:h-8 [&_.brand-symbol]:w-8 [&>span:last-child]:text-base" /></Link>
            <div className="hidden lg:block"><PageNav /></div>
          </div>
          <ChatLangSelector value={chatLang} onChange={setChatLang} dialect={dialect} onDialectChange={setDialect} label={t("chat.replyIn")} />
        </div>
      </header>

      {/* Messages — only scrollable area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-4xl px-3 py-6 sm:px-4 sm:py-8">
          <h1 className="sr-only">{t("chat.srTitle")}</h1>
          {messages.length === 0 ? (
            <div className="mx-auto max-w-2xl py-8 text-center sm:py-12">
              <BrandLogo compact className="[&_.brand-symbol]:h-16 [&_.brand-symbol]:w-16" />
              <h2 className="mt-6 font-display text-2xl font-semibold sm:text-3xl">{t("chat.hello")}</h2>
              <p className="mt-3 text-muted-foreground">{t("chat.intro")}</p>
              <div className="mt-8 grid gap-2.5 sm:grid-cols-2">
                {suggestions.map((s) => (
                  <Button variant="ghost" key={s} onClick={() => send(s)} className="h-auto whitespace-normal rounded-lg border border-border bg-card px-4 py-4 text-left text-sm text-foreground transition hover:border-primary/50 hover:bg-primary/5">
                    {s}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {messages.map((m, i) => (
                <MessageBubble key={i} role={m.role} content={m.content} sources={m.sources} />
              ))}
              {loading && messages[messages.length - 1]?.role === "user" && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {deepSearch ? t("chat.deepSearching") : webSearch ? t("chat.webSearching") : t("chat.thinking")}
                </div>
              )}
            </div>
          )}
          {error && (
            <div role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
              <p>{error}</p>
              {!user && <Button asChild variant="outline" className="mt-3"><Link to="/auth" search={{ next: "/chat" }}>{copy.signIn}</Link></Button>}
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="flex-none border-t border-border bg-background">
        <div className="mx-auto w-full max-w-4xl px-3 pt-2 sm:px-4">
          {/* Attachments preview */}
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {attachments.map((a, i) => (
                <div key={i} className="group relative flex items-center gap-2 rounded-lg border border-border bg-card px-2 py-1.5 text-xs">
                  {a.previewUrl ? (
                    <img src={a.previewUrl} alt={a.name} className="h-8 w-8 rounded object-cover" />
                  ) : a.mimeType.startsWith("image/") ? (
                    <ImageIcon className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <FileText className="h-4 w-4 text-muted-foreground" />
                  )}
                  <span className="max-w-[140px] truncate">{a.name}</span>
                  <Button variant="ghost"
                    type="button"
                    onClick={() => removeAttachment(i)}
                    className="rounded-full p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    aria-label={t("chat.remove")}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          {/* Active mode chips */}
          {(webSearch || deepSearch) && (
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {webSearch && !deepSearch && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-primary bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                  <Globe className="h-3.5 w-3.5" /> {t("chat.webSearch")}
                  <Button variant="ghost" type="button" onClick={() => setWebSearch(false)} className="ml-0.5 rounded-full p-0.5 hover:bg-primary/20" aria-label={t("chat.disable")}>
                    <X className="h-3 w-3" />
                  </Button>
                </span>
              )}
              {deepSearch && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-primary bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                  <Telescope className="h-3.5 w-3.5" /> {t("chat.deepSearch")}
                  <Button variant="ghost" type="button" onClick={() => setDeepSearch(false)} className="ml-0.5 rounded-full p-0.5 hover:bg-primary/20" aria-label={t("chat.disable")}>
                    <X className="h-3 w-3" />
                  </Button>
                </span>
              )}
            </div>
          )}

        </div>


        <form
          onSubmit={(e) => { e.preventDefault(); send(input); }}
          className="mx-auto flex max-w-4xl items-end gap-2 px-3 pb-3 sm:px-4 sm:pb-4"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPT}
            className="hidden"
            onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }}
          />

          {/* (+) menu : fichier, caméra, recherche, recherche approfondie */}
          <div className="relative" ref={plusRef}>
            <Button variant="ghost"
              type="button"
              onClick={() => setPlusOpen((v) => !v)}
              disabled={loading}
              aria-haspopup="menu"
              aria-expanded={plusOpen}
              aria-label={t("chat.add")}
              title={t("chat.addHint")}
              className={`inline-flex h-[52px] w-[52px] flex-none items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-50 ${
                plusOpen
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Plus className={`h-5 w-5 transition-transform ${plusOpen ? "rotate-45" : ""}`} />
            </Button>
            {plusOpen && (
              <div
                role="menu"
                className="absolute bottom-[60px] start-0 z-50 w-60 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg"
              >
                <Button variant="ghost"
                  type="button"
                  role="menuitem"
                  disabled={attachments.length >= MAX_ATTACHMENTS}
                  onClick={() => { setPlusOpen(false); fileInputRef.current?.click(); }}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Paperclip className="h-4 w-4 text-muted-foreground" />
                  <span>{t("chat.addFile")}</span>
                </Button>
                <Button variant="ghost"
                  type="button"
                  role="menuitem"
                  disabled={attachments.length >= MAX_ATTACHMENTS}
                  onClick={() => { setPlusOpen(false); cameraInputRef.current?.click(); }}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Camera className="h-4 w-4 text-muted-foreground" />
                  <span>{t("chat.camera")}</span>
                </Button>
                <div className="my-1 h-px bg-border" />
                <Button variant="ghost"
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={webSearch && !deepSearch}
                  onClick={() => { setWebSearch((v) => !v); setDeepSearch(false); setPlusOpen(false); }}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-accent"
                >
                  <span className="flex items-center gap-3">
                    <Search className="h-4 w-4 text-muted-foreground" />
                    <span>{t("chat.webSearch")}</span>
                  </span>
                  {webSearch && !deepSearch && <Check className="h-4 w-4 text-primary" />}
                </Button>
                <Button variant="ghost"
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={deepSearch}
                  onClick={() => { setDeepSearch((v) => !v); setWebSearch(false); setPlusOpen(false); }}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-accent"
                >
                  <span className="flex items-center gap-3">
                    <Telescope className="h-4 w-4 text-muted-foreground" />
                    <span>{t("chat.deepSearch")}</span>
                  </span>
                  {deepSearch && <Check className="h-4 w-4 text-primary" />}
                </Button>
              </div>
            )}
          </div>

          <textarea
            ref={textareaRef}
            id="chat-message"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              // Entrée = retour à la ligne. Ctrl/Cmd+Entrée = envoyer.
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder={t("chat.placeholder")}
            aria-label={t("chat.aria.msg")}
            title={t("chat.enterHint")}
            className="min-w-0 min-h-[52px] max-h-[200px] flex-1 resize-none rounded-lg border border-border bg-card px-4 py-3.5 text-base leading-relaxed text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          <Button variant="default"
            type="submit"
            disabled={loading || authLoading || (!input.trim() && attachments.length === 0)}
            className="inline-flex h-[52px] w-[52px] flex-none items-center justify-center rounded-lg bg-primary text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={t("chat.send")}
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
          </Button>
        </form>
      </div>
    </div>
  );
}

function ChatLangSelector({
  value, onChange, dialect, onDialectChange, label,
}: {
  value: Lang;
  onChange: (l: Lang) => void;
  dialect: Dialect;
  onDialectChange: (d: Dialect) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANGUAGES.find((l) => l.code === value) ?? LANGUAGES[0];
  const currentDialect = DIALECTS.find((d) => d.code === dialect) ?? DIALECTS[0];

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <Button variant="ghost"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={label}
      >
        <Languages className="h-3.5 w-3.5" />
        <span>{current.code.toUpperCase()}{value === "ff" ? ` · ${currentDialect.code.split("_").map((s) => s[0].toUpperCase()).join("")}` : ""}</span>
        <ChevronDown className="h-3 w-3" />
      </Button>
      {open && (
        <div className="absolute end-0 z-50 mt-2 w-64 overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-lg">
          <div className="border-b border-border px-3 py-1.5 text-[10px] uppercase tracking-widest text-muted-foreground">
            {label}
          </div>
          <ul role="listbox">
            {LANGUAGES.map((l) => (
              <li key={l.code}>
                <Button variant="ghost"
                  role="option"
                  aria-selected={l.code === value}
                  onClick={() => { onChange(l.code); if (l.code !== "ff") setOpen(false); }}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-accent"
                >
                  <span className="flex items-center gap-2">
                    <span aria-hidden>{l.flag}</span>
                    <span>{l.native}</span>
                  </span>
                  {l.code === value && <Check className="h-3.5 w-3.5 text-primary" />}
                </Button>
              </li>
            ))}
          </ul>
          <div className="border-t border-border px-3 py-1.5 text-[10px] uppercase tracking-widest text-muted-foreground">
            Pulaar — Dialecte
          </div>
          <ul role="listbox">
            {DIALECTS.map((d) => (
              <li key={d.code}>
                <Button variant="ghost"
                  role="option"
                  aria-selected={d.code === dialect}
                  onClick={() => { onDialectChange(d.code); setOpen(false); }}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-accent"
                >
                  <span className="flex flex-col items-start leading-tight">
                    <span>{d.label}</span>
                    {d.region && <span className="text-[10px] text-muted-foreground">{d.region}</span>}
                  </span>
                  {d.code === dialect && <Check className="h-3.5 w-3.5 text-primary" />}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}


function MessageActions({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<"up" | "down" | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* ignore */ }
  };

  const speak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(content);
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ text: content });
      } else {
        await navigator.clipboard.writeText(content);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch { /* ignore */ }
  };

  const btn = "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition hover:bg-accent hover:text-foreground";

  return (
    <div className="mt-2 flex flex-wrap items-center gap-0.5 -ml-1">
      <Button variant="ghost" type="button" onClick={copy} className={btn} aria-label="Copier" title="Copier">
        {copied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
      </Button>
      <Button variant="ghost" type="button" onClick={speak} className={`${btn} ${speaking ? "text-primary" : ""}`} aria-label="Écouter" title="Écouter">
        <Volume2 className="h-4 w-4" />
      </Button>
      <Button variant="ghost" type="button" onClick={() => setFeedback(feedback === "up" ? null : "up")} className={`${btn} ${feedback === "up" ? "text-primary" : ""}`} aria-label="J'aime" title="J'aime">
        <ThumbsUp className="h-4 w-4" />
      </Button>
      <Button variant="ghost" type="button" onClick={() => setFeedback(feedback === "down" ? null : "down")} className={`${btn} ${feedback === "down" ? "text-primary" : ""}`} aria-label="Je n'aime pas" title="Je n'aime pas">
        <ThumbsDown className="h-4 w-4" />
      </Button>
      <Button variant="ghost" type="button" onClick={share} className={btn} aria-label="Partager" title="Partager">
        <Share className="h-4 w-4" />
      </Button>
      <Button variant="ghost" type="button" className={btn} aria-label="Plus" title="Plus">
        <MoreHorizontal className="h-4 w-4" />
      </Button>
    </div>
  );
}

function MessageBubble({ role, content, sources }: Msg) {
  const isUser = role === "user";
  const isMobile = useIsMobile();
  const [showSources, setShowSources] = useState(false);
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`flex min-w-0 max-w-[96%] gap-2.5 sm:max-w-[88%] ${isUser ? "flex-row-reverse" : ""}`}>
        <div className={`flex h-8 w-8 flex-none items-center justify-center rounded-md font-sans text-xs font-bold ${isUser ? "bg-primary text-primary-foreground" : "bg-earth text-[var(--gold)]"}`}>
          {isUser ? "Vo" : <BrandLogo compact className="[&_.brand-symbol]:h-8 [&_.brand-symbol]:w-8" />}
        </div>
        <div
          className={`min-w-0 break-words rounded-lg px-4 py-3 text-[15px] leading-relaxed ${
            isUser
              ? "bg-primary text-primary-foreground whitespace-pre-wrap"
              : "border border-border bg-card text-foreground shadow-sm"
          }`}
        >
          {content ? (
            isUser ? content : (
              <div className="prose prose-base max-w-none text-foreground prose-p:my-2 prose-p:text-foreground prose-p:leading-relaxed prose-strong:text-earth prose-strong:font-semibold prose-ul:my-2 prose-ol:my-2 prose-li:my-1 prose-li:text-foreground prose-headings:font-display prose-headings:text-earth prose-headings:mt-3 prose-headings:mb-1.5 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:bg-muted prose-code:text-foreground prose-code:before:content-none prose-code:after:content-none">
                <ReactMarkdown>{content}</ReactMarkdown>
              </div>
            )
          ) : (
            <span className="opacity-50">…</span>
          )}
          {!isUser && content && <MessageActions content={content} />}
          {!isUser && sources && sources.length > 0 && (
            <div className="mt-3 border-t border-border/60 pt-2">
              <Button variant="ghost"
                type="button"
                onClick={() => setShowSources((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
                aria-expanded={showSources}
              >
                <Globe className="h-3 w-3" />
                <span>{sources.length} source{sources.length > 1 ? "s" : ""}</span>
                <ChevronRight className={`h-3 w-3 transition-transform ${showSources ? "rotate-90" : ""}`} />
              </Button>
              {showSources && (
                <ol className={`mt-2 space-y-1.5 text-xs ${isMobile ? "max-h-44 overflow-y-auto pr-1" : ""}`}>
                  {sources.map((s, i) => {
                    let host = "";
                    try { host = new URL(s.url).hostname.replace(/^www\./, ""); } catch { /* ignore */ }
                    return (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-0.5 inline-flex h-4 min-w-4 flex-none items-center justify-center rounded bg-muted px-1 text-[10px] font-semibold text-muted-foreground">{i + 1}</span>
                        <a href={s.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 hover:underline">
                          <span className="block truncate text-foreground">{s.title}</span>
                          {host && <span className="block truncate text-[10px] text-muted-foreground">{host}</span>}
                        </a>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
