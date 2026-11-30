#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = ['README.md', ...fs.readdirSync(path.join(root, 'docs')).filter((name) => name.endsWith('.md')).map((name) => path.join('docs', name))];
const missing = [];

for (const relative of files) {
  const absolute = path.join(root, relative);
  if (!fs.existsSync(absolute)) {
    missing.push(`${relative}: file not found`);
    continue;
  }
  const text = fs.readFileSync(absolute, 'utf8');
  for (const match of text.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1].trim();
    if (/^(?:[a-z]+:|#)/i.test(target)) {
      continue;
    }
    const clean = target.split('#')[0].split('?')[0];
    if (clean === '') {
      continue;
    }
    const resolved = path.resolve(path.dirname(absolute), clean);
    if (!fs.existsSync(resolved)) {
      missing.push(`${relative}: ${target}`);
    }
  }
}

if (missing.length > 0) {
  console.error('Nenalezené odkazy:');
  for (const item of missing) {
    console.error(`- ${item}`);
  }
  process.exit(1);
}
console.log('Všechny relativní odkazy v README.md a docs/*.md existují.');
