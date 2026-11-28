import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { canSendMessage, GUEST_LIMITS, MEMBER_LIMITS, QUOTA_WINDOW_MS, quotaKind, type QuotaCounts, type QuotaKind } from "@/lib/chat-quota";

const empty: QuotaCounts = { simple: 0, search: 0, deep: 0, total: 0 };
const sql = readFileSync("drizzle/migrations/0002_enforce_chat_message_limits.sql", "utf8");
const serverLimits = [...sql.matchAll(/'({"simple":\d+,"search":\d+,"deep":\d+,"total":\d+})'::jsonb/g)].map((match) => JSON.parse(match[1]) as QuotaCounts);
const serverMember = serverLimits[0];
const serverGuest = serverLimits[1];

function boundary(kind: QuotaKind, limit: number, member: boolean) {
  const limits = member ? MEMBER_LIMITS : GUEST_LIMITS;
  expect(limits[kind]).toBe(limit);
  expect((member ? serverMember : serverGuest)?.[kind]).toBe(limit);
  expect(canSendMessage({ ...empty, [kind]: limit - 1, total: limit - 1 }, limits, kind)).toBe(true);
  expect(canSendMessage({ ...empty, [kind]: limit, total: limit }, limits, kind)).toBe(false);
}

it("un invité a 5 messages simples, pas 6", () => boundary("simple", 5, false));
it("un invité a 7 recherches, pas 8", () => boundary("search", 7, false));
it("un invité a 10 recherches approfondies, pas 11", () => boundary("deep", 10, false));
it("un membre a 20 simples, pas 21", () => boundary("simple", 20, true));
it("un membre a 15 recherches, pas 16", () => boundary("search", 15, true));
it("un membre a 10 recherches approfondies, pas 11", () => boundary("deep", 10, true));
it("les membres ne dépassent pas 20 messages, tous modes confondus", () => {
  expect(MEMBER_LIMITS.total).toBe(20);
  expect(serverMember?.total).toBe(20);
  const counts = { simple: 5, search: 5, deep: 10, total: 20 };
  expect(canSendMessage(counts, MEMBER_LIMITS, "simple")).toBe(false);
  expect(canSendMessage(counts, MEMBER_LIMITS, "search")).toBe(false);
  expect(canSendMessage({ ...counts, deep: 9, total: 19 }, MEMBER_LIMITS, "search")).toBe(true);
});
it("l'épuisement des simples n'épuise pas les recherches d'un invité", () => {
  expect(canSendMessage({ ...empty, simple: 5, total: 5 }, GUEST_LIMITS, "search")).toBe(true);
  expect(canSendMessage({ ...empty, simple: 5, search: 7, total: 12 }, GUEST_LIMITS, "deep")).toBe(true);
});
it("la recherche approfondie ne consomme qu'un seul mode", () => {
  expect(quotaKind(true, true)).toBe("deep");
  expect(quotaKind(true, false)).toBe("search");
  expect(quotaKind(false, false)).toBe("simple");
});
it("conserve la fenêtre existante de cinq heures", () => {
  expect(QUOTA_WINDOW_MS).toBe(18_000_000);
  const hours = sql.match(/created_at <= now\(\) - interval '(\d+) hours'/)?.[1];
  expect(Number(hours) * 60 * 60 * 1000).toBe(18_000_000);
});