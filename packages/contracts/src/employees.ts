import { z } from 'zod';

/** Roles the owner can assign to employees (prodavač(ka), pekař(ka)). */
export const EmployeeRole = z.enum(['STAFF', 'BAKER']);
export type EmployeeRole = z.infer<typeof EmployeeRole>;

export const EmployeeInput = z.object({
  displayName: z.string().trim().min(2).max(100),
  email: z.email(),
  role: EmployeeRole,
  password: z.string().min(8).max(200),
});
export type EmployeeInput = z.infer<typeof EmployeeInput>;

export const EmployeeUpdateInput = z.object({
  displayName: z.string().trim().min(2).max(100),
  email: z.email(),
  role: EmployeeRole,
  /** Optional new password; omitted or empty keeps the current one. */
  password: z.union([z.string().min(8).max(200), z.literal('')]).optional(),
});
export type EmployeeUpdateInput = z.infer<typeof EmployeeUpdateInput>;

export interface EmployeeDto {
  id: string;
  displayName: string;
  email: string;
  role: EmployeeRole;
  createdAt: string;
}
