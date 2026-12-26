import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireApiSession, prismaLangToCode } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { Errors } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { synthesizeSarvamSpeech } from "@/lib/sarvam/tts";

export const maxDuration = 60;

const schema = z.object({ questionId: z.string().min(1) });

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("tts", user.id);
    const { attemptId } = await context.params;
    const { questionId } = schema.parse(await request.json());

    const attempt = await prisma.examAttempt.findFirst({
      where: { id: attemptId, userId: user.id },
      include: {
        exam: {
          include: { questions: { where: { id: questionId } } },
        },
      },
    });
    if (!attempt) throw Errors.notFound("Exam attempt not found.");
    const question = attempt.exam.questions[0];
    if (!question) throw Errors.notFound("Question not found.");

    const languageCode = prismaLangToCode(attempt.exam.language);
    const tts = await synthesizeSarvamSpeech({
      text: question.prompt.slice(0, 2400),
      languageCode,
    });

    await prisma.examAnswer.upsert({
      where: { attemptId_questionId: { attemptId: attempt.id, questionId: question.id } },
      create: {
        attemptId: attempt.id,
        questionId: question.id,
        ttsProvider: `sarvam:${tts.model}`,
        visitStatus: "NOT_ANSWERED",
      },
      update: { ttsProvider: `sarvam:${tts.model}` },
    });

    return apiSuccess({
      audioBase64: tts.audioBase64,
      mimeType: tts.mimeType,
      speaker: tts.speaker,
      provider: `sarvam:${tts.model}`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
