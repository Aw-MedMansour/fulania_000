import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { ChatQuota } from "@/lib/chat-quota";

export const CHAT_FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;
const GUEST_TICKET_KEY = "fulania.chat.guest-ticket";
export function getGuestTicket(): string | null {
  try { return localStorage.getItem(GUEST_TICKET_KEY); } catch { return null; }
}

export function useChatQuota(userId: string | undefined, authLoading: boolean) {
  const [quota, setQuota] = useState<ChatQuota | null>(null);
  const refresh = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return;
    const response = await fetch(CHAT_FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
      body: JSON.stringify({ action: "quota", guestToken: getGuestTicket() }),
    });
    if (response.ok) {
      const result = await response.json();
      if (result.guestToken) {
        try { localStorage.setItem(GUEST_TICKET_KEY, result.guestToken); } catch { /* Server still enforces the network bucket. */ }
      }
      setQuota(result);
    }
  }, []);

  useEffect(() => {
    setQuota(null);
    if (authLoading || !userId) return;
    void refresh().catch(() => {});
    const timer = setInterval(() => { void refresh().catch(() => {}); }, 60_000);
    return () => clearInterval(timer);
  }, [userId, authLoading, refresh]);

  return { quota, setQuota, refresh };
}