import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import type { PrismaLanguageCode, SourceCitation } from "@/types";

export const chatRepository = {
  /** Save the complete turn in one transaction and touch conversation only once. */
  async addTurn(data: {
    conversationId: string; question: string; answer: string; language: PrismaLanguageCode;
    sources: SourceCitation[]; modelUsed: string; tokenUsage?: Prisma.InputJsonValue;
  }) {
    const userCreatedAt = new Date();
    const assistantCreatedAt = new Date(userCreatedAt.getTime() + 1);
    const [messages] = await prisma.$transaction([
      prisma.message.createManyAndReturn({ data: [
        { conversationId: data.conversationId, role: "USER", content: data.question, language: data.language, createdAt: userCreatedAt },
        { conversationId: data.conversationId, role: "ASSISTANT", content: data.answer, language: data.language,
          sources: data.sources as unknown as Prisma.InputJsonValue, modelUsed: data.modelUsed, tokenUsage: data.tokenUsage, createdAt: assistantCreatedAt },
      ] }),
      prisma.conversation.update({ where: { id: data.conversationId }, data: { updatedAt: new Date() } }),
    ]);
    return messages.find(message => message.role === "ASSISTANT")!;
  },
  async listConversations(userId: string, documentId?: string) {
    return prisma.conversation.findMany({
      where: {
        userId,
        ...(documentId ? { documentId } : {}),
      },
      orderBy: { updatedAt: "desc" },
      include: {
        document: {
          select: { id: true, title: true, pageCount: true, status: true },
        },
        _count: { select: { messages: true } },
      },
      take: 50,
    });
  },

  async getConversationWithMessages(conversationId: string, userId: string) {
    return prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      include: {
        document: {
          select: { id: true, title: true, pageCount: true, status: true },
        },
        messages: {
          orderBy: { createdAt: "asc" },
        },
      },
    });
  },

  async createConversation(data: {
    userId: string;
    documentId: string;
    title: string;
    language: PrismaLanguageCode;
  }) {
    return prisma.conversation.create({ data });
  },

  async addMessage(data: {
    conversationId: string;
    role: "USER" | "ASSISTANT" | "SYSTEM";
    content: string;
    language: PrismaLanguageCode;
    sources?: SourceCitation[];
    modelUsed?: string;
    tokenUsage?: Prisma.InputJsonValue;
  }) {
    const [message] = await prisma.$transaction([
      prisma.message.create({
        data: {
          conversationId: data.conversationId,
          role: data.role,
          content: data.content,
          language: data.language,
          sources: data.sources
            ? (data.sources as unknown as Prisma.InputJsonValue)
            : undefined,
          modelUsed: data.modelUsed,
          tokenUsage: data.tokenUsage,
        },
      }),
      prisma.conversation.update({
        where: { id: data.conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);
    return message;
  },

  async getRecentMessages(conversationId: string, limit = 8) {
    const rows = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { role: true, content: true },
    });
    return rows.reverse();
  },

  async deleteConversation(conversationId: string, userId: string) {
    const existing = await prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      select: { id: true },
    });
    if (!existing) return false;
    await prisma.conversation.delete({ where: { id: existing.id } });
    return true;
  },

  async setMessageSaved(messageId: string, userId: string, isSaved: boolean) {
    const msg = await prisma.message.findFirst({
      where: { id: messageId, conversation: { userId } },
      select: { id: true },
    });
    if (!msg) return null;
    return prisma.message.update({
      where: { id: msg.id },
      data: { isSaved },
    });
  },
};
