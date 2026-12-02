import { z } from 'zod';

export const updateProgressSchema = z.object({
  currentPage: z.number().int().min(1),
});