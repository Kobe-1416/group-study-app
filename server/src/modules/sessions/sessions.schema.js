import { z } from 'zod';

export const createSessionSchema = z.object({
  title: z.string().trim().min(2).max(160),
}).strict();

export const sessionIdSchema = z.uuid();