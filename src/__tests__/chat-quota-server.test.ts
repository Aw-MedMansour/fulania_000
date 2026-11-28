import { afterAll, expect, it } from "vitest";
import postgres from "postgres";

// Explicit isolated test database only; never run writes against a live account.
const url = process.env["CHAT_QUOTA_TEST_DB_URL"];
const db = url ? postgres(url, { max: 2, prepare: false, connect_timeout: 10 }) : null;
afterAll(async () => { await db?.end(); });

async function verifyBoundary(member: boolean, kind: string, limit: number) {
  if (!db) throw new Error("Connexion de test indisponible");
  const subject = `${member ? "user" : "guest"}:test-${crypto.randomUUID()}`;
  const rollback = new Error("quota-test-rollback");
  try {
    await db.begin(async (tx) => {
      for (let i = 0; i < limit; i++) {
        const rows = await tx`select public.check_chat_quota(${subject}, ${member}, ${kind}, true) as quota`;
        expect(rows[0]?.["quota"]["allowed"]).toBe(true);
        expect(rows[0]?.["quota"]["counts"][kind]).toBe(i + 1);
      }
      const denied = await tx`select public.check_chat_quota(${subject}, ${member}, ${kind}, true) as quota`;
      expect(denied[0]?.["quota"]["allowed"]).toBe(false);
      expect(denied[0]?.["quota"]["counts"][kind]).toBe(limit);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

it.skipIf(!db)("serveur : invité limité à 5 simples", () => verifyBoundary(false, "simple", 5));
it.skipIf(!db)("serveur : invité limité à 7 recherches", () => verifyBoundary(false, "search", 7));
it.skipIf(!db)("serveur : invité limité à 10 recherches approfondies", () => verifyBoundary(false, "deep", 10));
it.skipIf(!db)("serveur : membre limité à 20 simples", () => verifyBoundary(true, "simple", 20));
it.skipIf(!db)("serveur : membre limité à 15 recherches", () => verifyBoundary(true, "search", 15));
it.skipIf(!db)("serveur : membre limité à 10 recherches approfondies", () => verifyBoundary(true, "deep", 10));
it.skipIf(!db)("serveur : 20 messages maximum tous modes confondus", async () => {
  if (!db) throw new Error("Connexion de test indisponible");
  const subject = `user:test-${crypto.randomUUID()}`;
  const rollback = new Error("quota-test-rollback");
  try {
    await db.begin(async (tx) => {
      for (const kind of [...Array<string>(5).fill("simple"), ...Array<string>(5).fill("search"), ...Array<string>(10).fill("deep")]) {
        const rows = await tx`select public.check_chat_quota(${subject}, true, ${kind}, true) as quota`;
        expect(rows[0]?.["quota"]["allowed"]).toBe(true);
      }
      for (const kind of ["simple", "search", "deep"]) {
        const rows = await tx`select public.check_chat_quota(${subject}, true, ${kind}, true) as quota`;
        expect(rows[0]?.["quota"]["allowed"]).toBe(false);
        expect(rows[0]?.["quota"]["counts"]["total"]).toBe(20);
      }
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
});