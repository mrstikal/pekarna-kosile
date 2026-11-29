import { z } from 'zod';

export interface EmailDto {
  id: string;
  to: string;
  subject: string;
  body: string;
  kind: string;
  transport: string;
  createdAt: string;
  deliveredAt: string | null;
}

export const EmailQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type EmailQuery = z.infer<typeof EmailQuery>;
