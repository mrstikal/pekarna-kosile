import { z } from 'zod';

export const CustomerKind = z.enum(['PERSON', 'BUSINESS']);

const EmailInput = z.union([z.email(), z.literal('')]);

export const CustomerQuery = z.object({
  q: z.string().max(100).optional(),
});

export type CustomerQuery = z.infer<typeof CustomerQuery>;

export const CustomerInput = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().min(1),
  email: EmailInput.optional(),
  kind: CustomerKind,
  note: z.string().max(500).optional(),
});

export type CustomerInput = z.infer<typeof CustomerInput>;

export const CustomerPatchInput = z.object({
  name: z.string().min(2).max(100).optional(),
  email: EmailInput.optional(),
  kind: CustomerKind.optional(),
  note: z.string().max(500).optional(),
});

export type CustomerPatchInput = z.infer<typeof CustomerPatchInput>;

export interface CustomerDto {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  kind: 'PERSON' | 'BUSINESS';
  note: string;
  isLinked: boolean;
  noShowCount: number;
  blockedOnline: boolean;
}

export interface RecentReservationDto {
  id: string;
  number: number;
  date: string;
  status: string;
  totalHalers: number;
}

export interface CustomerDetailDto extends CustomerDto {
  recentReservations: RecentReservationDto[];
}

export interface LinkRequestDto {
  id: string;
  status: string;
  createdAt: string;
  user: { id: string; email: string; displayName: string };
  customer: { id: string; name: string; phone: string };
}

export const LinkRequestQuery = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
});

export type LinkRequestQuery = z.infer<typeof LinkRequestQuery>;
