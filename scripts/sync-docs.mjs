#!/usr/bin/env node
/**
 * docs:sync — copy the editing source under `docs-kit/` into the live
 * locations the app renders from:
 *
 *   docs-kit/content/**    → src/docs/content/**
 *   docs-kit/screenshots/**→ public/docs-assets/screenshots/**
 *
 * The screenshots copy is recursive, so it carries all three sets in one
 * pass: the themed `light/**` and `dark/**` variants plus the theme-less
 * base set kept as a fallback for any missing variant.
 *
 * Run after editing Markdown or swapping screenshots so the in-app `/docs`
 * picks up the changes. Adding a page still needs no code change — this
 * only syncs assets.
 */
import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const pairs = [
  ['docs-kit/content', 'src/docs/content'],
  ['docs-kit/screenshots', 'public/docs-assets/screenshots'],
];

for (const [from, to] of pairs) {
  const src = resolve(root, from);
  const dest = resolve(root, to);
  await rm(dest, { recursive: true, force: true });
  await mkdir(dest, { recursive: true });
  await cp(src, dest, { recursive: true });
  console.log(`docs:sync  ${from} → ${to}`);
}
console.log('docs:sync  done');
