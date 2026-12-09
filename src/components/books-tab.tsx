import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { BookOpen, Calendar, Download, FileText, Globe, Hash, Languages, Loader2, Search, ShieldCheck, Tag, Trash2, Upload, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { useLanguage } from "@/hooks/use-language";
import { listBooks, getBookDownloadUrl, type BookListItem } from "@/lib/books.functions";
import { cn } from "@/lib/utils";

function fmtSize(bytes: number | null): string {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${kb.toFixed(0)} KB`;
}

export function BooksTab() {
  const { t } = useLanguage();
  const { isAdmin } = useIsAdmin();
  const { user } = useAuth();
  const navigate = useNavigate();
  const fetchBooks = useServerFn(listBooks);
  const fetchDownload = useServerFn(getBookDownloadUrl);
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);
  const [selected, setSelected] = useState<BookListItem | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["library-books"],
    queryFn: () => fetchBooks(),
  });

  const books = data?.books ?? [];
  const filtered = q.trim()
    ? books.filter((b) => {
        const s = q.toLowerCase();
        return (
          b.title.toLowerCase().includes(s) ||
          b.author.toLowerCase().includes(s) ||
          (b.category ?? "").toLowerCase().includes(s) ||
          (b.dialect ?? "").toLowerCase().includes(s)
        );
      })
    : books;

  const onDownload = async (b: BookListItem) => {
    if (!user) {
      navigate({ to: "/auth" });
      return;
    }
    try {
      setDownloading(b.id);
      const { url } = await fetchDownload({ data: { id: b.id } });
      window.location.href = url;
      qc.setQueryData(["library-books"], (prev: any) =>
        prev
          ? {
              ...prev,
              books: prev.books.map((x: BookListItem) =>
                x.id === b.id ? { ...x, download_count: x.download_count + 1 } : x,
              ),
            }
          : prev,
      );
    } catch (e) {
      console.error(e);
      alert(t("library.dlError"));
    } finally {
      setTimeout(() => setDownloading(null), 1200);
    }
  };

  return (
    <div>
      {isAdmin && (
        <div className="mb-4 flex justify-end">
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--gold)]/40 bg-[var(--gold)]/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-widest text-earth">
            <ShieldCheck className="h-3 w-3" /> Admin
          </span>
        </div>
      )}
      {isAdmin && (
        <AdminUpload onUploaded={() => qc.invalidateQueries({ queryKey: ["library-books"] })} />
      )}

      <div className="mb-5 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("library.search")}
            className="pl-9"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {filtered.length} {t("library.count")}
        </span>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-lg border border-border bg-muted/30" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border py-20 text-center text-sm text-muted-foreground">
          {books.length === 0 ? t("library.empty") : t("library.noResults")}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((b) => (
            <article
              key={b.id}
              onClick={() => setSelected(b)}
              className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-card transition hover:border-primary/40 hover:shadow-lg"
            >
              <div className="relative aspect-[3/4] w-full overflow-hidden bg-gradient-to-br from-earth/10 to-[var(--gold)]/10">
                {b.cover_url ? (
                  <img
                    src={b.cover_url}
                    alt={b.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center p-6 text-center">
                    <span className="font-display text-xl font-semibold text-earth">{b.title}</span>
                  </div>
                )}
                {b.category && (
                  <span className="absolute right-2 top-2 rounded-full bg-[var(--gold)]/95 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-earth">
                    {b.category}
                  </span>
                )}
                {b.dialect && (
                  <span className="absolute left-2 top-2 rounded-full bg-earth/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cream">
                    {b.dialect}
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <h3 className="font-display text-lg font-semibold leading-tight text-earth line-clamp-2">
                  {b.title}
                </h3>
                <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <User className="h-3 w-3" /> {b.author}
                  {b.year ? <><span>·</span><Calendar className="h-3 w-3" /> {b.year}</> : null}
                </p>
                {b.description && (
                  <p className="line-clamp-3 text-xs text-foreground/70">{b.description}</p>
                )}
                <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                  <span className="text-[10px] text-muted-foreground">
                    ↓ {b.download_count} · {fmtSize(b.file_size_bytes)}
                  </span>
                  <Button
                    size="sm"
                    onClick={(e) => { e.stopPropagation(); onDownload(b); }}
                    disabled={downloading === b.id}
                    className={cn("gap-1.5", downloading === b.id && "opacity-70")}
                  >
                    {downloading === b.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    {t("library.download")}
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <BookDetailDialog
        book={selected}
        onClose={() => setSelected(null)}
        onDownload={onDownload}
        downloading={downloading}
      />
    </div>
  );
}

function BookDetailDialog({
  book,
  onClose,
  onDownload,
  downloading,
}: {
  book: BookListItem | null;
  onClose: () => void;
  onDownload: (b: BookListItem) => void;
  downloading: string | null;
}) {
  const { t } = useLanguage();
  return (
    <Dialog open={!!book} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        {book && (
          <>
            <DialogHeader>
              <DialogTitle className="font-display text-2xl text-earth">{book.title}</DialogTitle>
              <DialogDescription className="inline-flex items-center gap-1 text-sm">
                <User className="h-3.5 w-3.5" /> {book.author}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-5 sm:grid-cols-[180px_1fr]">
              <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-gradient-to-br from-earth/10 to-[var(--gold)]/10">
                {book.cover_url ? (
                  <img src={book.cover_url} alt={book.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center p-4 text-center">
                    <BookOpen className="h-10 w-10 text-earth/60" />
                  </div>
                )}
              </div>

              <div className="space-y-3 text-sm">
                {book.description && (
                  <p className="text-foreground/85">{book.description}</p>
                )}

                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
                  {book.category && (
                    <Info icon={Tag} label={t("library.detail.category")} value={book.category} />
                  )}
                  {book.language && (
                    <Info icon={Languages} label={t("library.detail.language")} value={book.language} />
                  )}
                  {book.dialect && (
                    <Info icon={Globe} label={t("library.detail.dialect")} value={book.dialect} />
                  )}
                  {book.year != null && (
                    <Info icon={Calendar} label={t("library.detail.year")} value={String(book.year)} />
                  )}
                  {book.pages != null && (
                    <Info icon={FileText} label={t("library.detail.pages")} value={String(book.pages)} />
                  )}
                  {book.isbn && (
                    <Info icon={Hash} label="ISBN" value={book.isbn} />
                  )}
                  {book.file_size_bytes != null && (
                    <Info icon={FileText} label={t("library.detail.size")} value={fmtSize(book.file_size_bytes)} />
                  )}
                  <Info icon={Download} label={t("library.detail.downloads")} value={String(book.download_count)} />
                </dl>

                <Button
                  onClick={() => onDownload(book)}
                  disabled={downloading === book.id}
                  className="w-full gap-2"
                >
                  {downloading === book.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  {t("library.download")}
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Info({ icon: Icon, label, value }: { icon: typeof Tag; label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3 w-3" /> {label}
      </span>
      <span className="font-medium text-earth">{value}</span>
    </div>
  );
}

const DIALECT_OPTS = ["fouta_toro", "fouta_djallon", "maasina", "aadamaawa"];
const LANG_OPTS = ["pulaar", "fr", "en", "ar"];

function AdminUpload({ onUploaded }: { onUploaded: () => void }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: "",
    author: "",
    description: "",
    language: "pulaar",
    dialect: "",
    category: "",
    year: "",
    isbn: "",
  });
  const [pdf, setPdf] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);

  const reset = () => {
    setForm({ title: "", author: "", description: "", language: "pulaar", dialect: "", category: "", year: "", isbn: "" });
    setPdf(null);
    setCover(null);
    setErr(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!form.title.trim() || !form.author.trim() || !pdf) {
      setErr(t("library.admin.required"));
      return;
    }
    if (pdf.type !== "application/pdf") {
      setErr(t("library.admin.pdfOnly"));
      return;
    }
    setBusy(true);
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const stamp = Date.now();
      const safeTitle = form.title.toLowerCase().replace(/[^\w]+/g, "-").slice(0, 60);
      const pdfPath = `${stamp}-${safeTitle}.pdf`;

      const { error: pdfErr } = await supabase.storage
        .from("books-pdfs")
        .upload(pdfPath, pdf, { contentType: "application/pdf", upsert: false });
      if (pdfErr) throw pdfErr;

      let coverPath: string | null = null;
      if (cover) {
        const ext = cover.name.split(".").pop()?.toLowerCase() || "jpg";
        coverPath = `${stamp}-${safeTitle}.${ext}`;
        const { error: cErr } = await supabase.storage
          .from("books-covers")
          .upload(coverPath, cover, { contentType: cover.type, upsert: false });
        if (cErr) throw cErr;
      }

      const { data: { user } } = await supabase.auth.getUser();
      const { error: insErr } = await supabase.from("books").insert({
        is_published: true,
        title: form.title.trim(),
        author: form.author.trim(),
        description: form.description.trim() || null,
        language: form.language || null,
        dialect: form.dialect || null,
        category: form.category.trim() || null,
        year: form.year ? Number(form.year) : null,
        isbn: form.isbn.trim() || null,
        pdf_path: pdfPath,
        pdf_url: pdfPath,
        cover_path: coverPath,
        cover_url: coverPath,
        file_size_bytes: pdf.size,
        created_by: user?.id ?? null,
      });
      if (insErr) throw insErr;

      reset();
      setOpen(false);
      onUploaded();
    } catch (e: any) {
      setErr(e?.message ?? "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-6 rounded-xl border border-[var(--gold)]/40 bg-gradient-to-br from-[var(--gold)]/5 to-[var(--terracotta)]/5 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Upload className="h-4 w-4 text-earth" />
          <p className="text-sm font-semibold text-earth">{t("library.admin.title")}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setOpen((v) => !v)}>
          {open ? t("library.admin.close") : t("library.admin.add")}
        </Button>
      </div>

      {open && (
        <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">{t("library.admin.fTitle")} *</span>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">{t("library.admin.fAuthor")} *</span>
            <Input value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} required />
          </label>
          <label className="sm:col-span-2 flex flex-col gap-1 text-xs">
            <span className="font-medium">{t("library.admin.fDesc")}</span>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={3}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">{t("library.admin.fLang")}</span>
            <select
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value })}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            >
              {LANG_OPTS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">{t("library.admin.fDialect")}</span>
            <select
              value={form.dialect}
              onChange={(e) => setForm({ ...form, dialect: e.target.value })}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">—</option>
              {DIALECT_OPTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">{t("library.admin.fCat")}</span>
            <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">{t("library.admin.fYear")}</span>
            <Input type="number" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
          </label>
          <label className="sm:col-span-2 flex flex-col gap-1 text-xs">
            <span className="font-medium">ISBN</span>
            <Input value={form.isbn} onChange={(e) => setForm({ ...form, isbn: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">{t("library.admin.fPdf")} *</span>
            <input
              type="file"
              accept="application/pdf"
              onChange={(e) => setPdf(e.target.files?.[0] ?? null)}
              required
              className="text-xs"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">{t("library.admin.fCover")}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setCover(e.target.files?.[0] ?? null)}
              className="text-xs"
            />
          </label>
          {err && <p className="sm:col-span-2 text-xs text-destructive">{err}</p>}
          <div className="sm:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={reset} disabled={busy}>
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> {t("library.admin.reset")}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> {t("library.admin.uploading")}</> : <><Upload className="mr-1.5 h-4 w-4" /> {t("library.admin.publish")}</>}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
