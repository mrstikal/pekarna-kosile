import { z } from 'zod';

export const LoginInput = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof LoginInput>;

export const RegisterInput = z.object({
  name: z.string().min(2).max(100),
  email: z.email(),
  phone: z.string().min(1),
  password: z.string().min(8),
  consent: z.literal(true),
});

export type RegisterInput = z.infer<typeof RegisterInput>;

export interface CustomerSummaryDto {
  id: string;
  name: string;
  phone: string;
  email: string | null;
}

export interface MeDto {
  id: string;
  email: string;
  role: string;
  displayName: string;
  customer: CustomerSummaryDto | null;
  pendingLink: boolean;
}
