import { auth, defineMcp } from "@lovable.dev/mcp-js";

// Vite inlines the stable ref; the published SUPABASE_URL may be a proxy.
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";
import translateTool from "./tools/translate";
import cultureQaTool from "./tools/culture-qa";
import dictionaryLookupTool from "./tools/dictionary-lookup";
import grammarExplainTool from "./tools/grammar-explain";
import vocabularyLessonTool from "./tools/vocabulary-lesson";
import generateExerciseTool from "./tools/generate-exercise";
import textCorrectionTool from "./tools/text-correction";
import searchResourcesTool from "./tools/search-resources";

export default defineMcp({
  name: "fulania-mcp",
  title: "FulanIA — Pulaar & Fulɓe culture",
  version: "0.1.0",
  instructions:
    "FulanIA's public MCP server. Tools for the Pulaar / Fulfulde / Pular language and Fulɓe (Fulani/Peul) culture: translation between Pulaar / French / English / Arabic, dictionary lookup, grammar explanations, vocabulary lessons, exercises, text correction, culture Q&A, resource search. All tools require signing in with a FulanIA account and are read-only; per-user features (profile, progress) are available in the FulanIA web app.",
  // Every tool spends AI credits, so callers must sign in with a FulanIA account.
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    translateTool,
    dictionaryLookupTool,
    grammarExplainTool,
    vocabularyLessonTool,
    generateExerciseTool,
    textCorrectionTool,
    cultureQaTool,
    searchResourcesTool,
  ],
});
