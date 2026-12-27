import { createSarvamChatCompletion } from "@/lib/sarvam/chat";
import { SarvamError } from "@/lib/sarvam/errors";
import type { SarvamChatRequest, SarvamChatResponse } from "@/lib/sarvam/types";
import { callGeminiWithFallback, isGeminiConfigured } from "./client";

/** Keep the same grounded evidence and JSON contract when the primary LLM is busy. */
export async function createStudyChatCompletion(request: SarvamChatRequest): Promise<SarvamChatResponse> {
  try {
    return await createSarvamChatCompletion(request, { timeoutMs: 20_000, retries: 0, maxAttempts: 1 });
  } catch (error) {
    if (!(error instanceof SarvamError) || !isGeminiConfigured()) throw error;
    const transient = error.retryable || error.code === "TIMEOUT" || (error.code === "PROVIDER_ERROR" && error.statusCode >= 500);
    if (!transient) throw error;
    const instructions = request.messages.filter(message => message.role === "system" || message.role === "developer").map(message => message.content).join("\n\n");
    const result = await callGeminiWithFallback<{
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
    }>({
      timeoutMs: 12_000,
      totalTimeoutMs: 25_000,
      body: {
        systemInstruction: { parts: [{ text: instructions }] },
        contents: request.messages.filter(message => message.role === "user" || message.role === "assistant").map(message => ({ role: message.role === "assistant" ? "model" : "user", parts: [{ text: message.content }] })),
        generationConfig: { responseMimeType: "application/json", temperature: request.temperature ?? 0.2, maxOutputTokens: request.maxTokens ?? 4096 },
      },
    });
    const content = result.data.candidates?.[0]?.content?.parts?.map(part => part.text ?? "").join("").trim();
    if (!content) throw new SarvamError("INVALID_RESPONSE", "Fallback model returned no answer.", { retryable: true });
    const usage = result.data.usageMetadata;
    return { id: "", model: result.modelUsed, content, usage: usage ? { promptTokens: usage.promptTokenCount ?? 0, completionTokens: usage.candidatesTokenCount ?? 0, totalTokens: usage.totalTokenCount ?? 0 } : undefined };
  }
}
