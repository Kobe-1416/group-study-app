import { z } from 'zod';

const body = z.string().trim().min(1).max(5000);

export const createMessageSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('chat'), body }),
  z.object({
    kind: z.literal('question'),
    body,
    documentId: z.string().uuid(),
    pageNumber: z.number().int().min(1),
  }),
  z.object({
    kind: z.literal('answer'),
    body,
    replyToMessageId: z.string().uuid(),
  }),
]);

export const listMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  before: z.string().uuid().optional(),
});