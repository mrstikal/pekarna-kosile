import fs from 'node:fs';
import path from 'node:path';
import { parseCsv } from './csv';

export function seedDataDir(): string {
  return process.env.SEED_DATA_DIR ?? path.resolve(__dirname, '../../seed-data');
}

export function readCsv(name: string): Record<string, string>[] {
  return parseCsv(fs.readFileSync(path.join(seedDataDir(), name), 'utf8'));
}

export function readJson<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(seedDataDir(), name), 'utf8')) as T;
}
