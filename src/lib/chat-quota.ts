export type QuotaKind = "simple" | "search" | "deep";
export type QuotaCounts = Record<QuotaKind | "total", number>;
export const GUEST_LIMITS: QuotaCounts = { simple: 5, search: 7, deep: 10, total: 22 };
export const MEMBER_LIMITS: QuotaCounts = { simple: 20, search: 15, deep: 10, total: 20 };
export const QUOTA_WINDOW_MS = 5 * 60 * 60 * 1000;
export interface ChatQuota {
  allowed: boolean;
  member: boolean;
  counts: QuotaCounts;
  limits: QuotaCounts;
  resetAt: string | null;
}
export function quotaKind(webSearch: boolean, deepSearch: boolean): QuotaKind {
  return deepSearch ? "deep" : webSearch ? "search" : "simple";
}
export function canSendMessage(counts: QuotaCounts, limits: QuotaCounts, kind: QuotaKind) {
  return counts[kind] < limits[kind] && counts.total < limits.total;
}
export const quotaCopy = {
  fr: {
    invitation: "Connecte-toi ou utilise avec des limites la plateforme.",
    guest: "Sans compte : 5 messages simples, 7 recherches et 10 recherches approfondies.",
    member: "Avec un compte : 20 messages au total, dont au maximum 15 recherches et 10 recherches approfondies.",
    renewal: "Les limites se renouvellent progressivement après 5 heures.",
    exhausted: "Limite atteinte. Connecte-toi pour continuer à utiliser la plateforme.",
    memberExhausted: "Limite atteinte pour ce mode ou pour les 20 messages au total. Réessaie après le renouvellement.",
    signIn: "Se connecter",
  },
  ff: {
    invitation: "Naatu e konte maa walla huutoro kuutorgal ngal e keerol.",
    guest: "Ko aldaa e konte : 5 ɓatakuuje weeɓɗe, 7 njiilawuuji e 10 njiilawuuji luggiɗi.",
    member: "E konte : 20 ɓatakuuje fof, heen 15 njiilawuuji e 10 njiilawuuji luggiɗi tan.",
    renewal: "Keerol ngol hesɗitoto seeɗa-seeɗa caggal waktuuji 5.",
    exhausted: "A hewtii keerol ngol. Naatu e konte maa ngam jokkude.",
    memberExhausted: "A hewtii keerol ngol. Eto kadi caggal hesɗitinde.",
    signIn: "Naatu",
  },
  en: {
    invitation: "Sign in or use the platform with limits.",
    guest: "Without an account: 5 simple messages, 7 searches and 10 deep searches.",
    member: "With an account: 20 messages in total, including at most 15 searches and 10 deep searches.",
    renewal: "Limits renew progressively after 5 hours.",
    exhausted: "Limit reached. Sign in to continue using the platform.",
    memberExhausted: "This mode’s limit or the 20-message total has been reached. Try again after renewal.",
    signIn: "Sign in",
  },
  ar: {
    invitation: "سجّل الدخول أو استخدم المنصة بحدود.",
    guest: "بدون حساب: 5 رسائل بسيطة و7 عمليات بحث و10 عمليات بحث معمّق.",
    member: "مع حساب: 20 رسالة إجمالًا، منها 15 عملية بحث و10 عمليات بحث معمّق كحد أقصى.",
    renewal: "تتجدد الحدود تدريجيًا بعد 5 ساعات.",
    exhausted: "تم بلوغ الحد. سجّل الدخول لمتابعة استخدام المنصة.",
    memberExhausted: "تم بلوغ حد هذا الوضع أو إجمالي 20 رسالة. حاول مجددًا بعد التجديد.",
    signIn: "تسجيل الدخول",
  },
};