import { z } from 'zod';

export const createMessageSchema = z.object({
  body: z.string().trim().min(1).max(5000),
});

export const listMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  before: z.string().uuid().optional(),
});