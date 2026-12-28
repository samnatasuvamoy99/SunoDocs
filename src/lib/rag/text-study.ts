import { z } from "zod";
import { explicitPageNumbers } from "@/lib/visual/core";
import { isVisualQuestion } from "@/lib/visual/grounding";
import type { TextEvidence } from "@/lib/visual/grounding";
import type { LanguageCode } from "@/types";

export function prefersTextAnswer(question: string) {
  return !isVisualQuestion(question) && !/\b(table|circuit|switch|battery|resistor|voltage|equation|formula|current(?!\s+(?:page|chapter)))\b|সার্কিট|সমীকরণ|তালিকা|परिपथ|समीकरण|तालिका/i.test(question);
}
export function studyPageScope(question: string, currentPage?: number, includeReaderFallback = false) {
  const explicit = explicitPageNumbers(question).slice(0, 5);
  if (explicit.length) return explicit;
  if (/\b(?:entire|whole|full|all)\b.{0,30}\b(?:document|pdf|book|pages)\b|\bchapter\b/i.test(question)) return [];
  const pageRequest = /\b(important\s+points|key\s+(points|takeaways)|main\s+(points|ideas)|summar(y|ize|ise)|overview|revision\s+notes|this\s+page|current\s+page)\b|গুরুত্বপূর্ণ|সারাংশ|महत्वपूर्ण|सारांश/i.test(question);
  return (pageRequest || includeReaderFallback || !prefersTextAnswer(question)) && Number.isInteger(currentPage) && currentPage! > 0 ? [currentPage!] : [];
}
const textResponse = z.object({ answer: z.string().trim().min(1).max(20000), citedChunkIds: z.array(z.string()).default([]) });
export function finalizeTextStudyAnswer(raw: string, chunks: TextEvidence[], language: LanguageCode) {
  const clean = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  for (const candidate of [clean, clean.slice(clean.indexOf("{"), clean.lastIndexOf("}") + 1)]) {
    try {
      const parsed = textResponse.safeParse(JSON.parse(candidate));
      if (!parsed.success) continue;
      const citedChunkIds = [...new Set(parsed.data.citedChunkIds.map(id => id.replace(/^CHUNK:/i, "").trim()))].filter(id => chunks.some(chunk => chunk.id === id));
      if (citedChunkIds.length) return { answer: parsed.data.answer, citedChunkIds, citedVisualIds: [] };
    } catch { /* Fall back to explicitly labelled excerpts, never unsupported AI prose. */ }
  }
  const passages = chunks.filter(chunk => chunk.content.trim()).slice(0, 6);
  const title = language === "bn-IN" ? "নথি থেকে প্রাসঙ্গিক অংশ:" : language === "hi-IN" ? "दस्तावेज़ से प्रासंगिक अंश:" : "Relevant passages from your document:";
  const empty = language === "bn-IN" ? "এই প্রশ্নের জন্য পর্যাপ্ত নথির লেখা পাওয়া যায়নি।" : language === "hi-IN" ? "इस प्रश्न के लिए पर्याप्त दस्तावेज़ पाठ उपलब्ध नहीं है।" : "There is not enough extracted document text to answer this question.";
  return { answer: passages.length ? `${title}\n\n${passages.map(chunk => `- ${chunk.content.trim().slice(0, 650)} (p. ${chunk.pageNumber})`).join("\n\n")}` : empty,
    citedChunkIds: passages.map(chunk => chunk.id), citedVisualIds: [] };
}
