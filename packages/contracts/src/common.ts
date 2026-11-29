import { z } from 'zod';

export const LocalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(s + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  });

export const MinuteSchema = z.number().int().min(0).max(1439);

export const IdSchema = z.uuid();

export const HalersSchema = z.number().int().min(0);

export const CodeSchema = z.string().regex(/^[A-Z0-9_]{2,40}$/);
