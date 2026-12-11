#!/usr/bin/env node
// Extraction accuracy test (task G3, requirement R2).
//
// Runs every invoice photo in a folder through the real pipeline (upload → extract-invoice
// Edge Function → Amazon Textract) and compares the result with hand-written answers.
//
// Usage (from the paper-trail folder):
//   node scripts/extraction-accuracy.mjs path/to/invoices
//
// The folder needs the photos plus a labels.csv with the correct answers:
//   file,vendor,date,total,handwritten
//   fridge.png,Service Provider,2024-02-19,395.50,no
//   plumber.jpg,Clearwater Plumbing,2025-06-18,120.00,yes
//
// Each scan costs about 1 cent. The function allows 30 scans per account per day; this
// script signs in as a fresh test account, so for more than 30 invoices raise the limit first:
//   npx supabase secrets set DAILY_SCAN_LIMIT=100
//
// Writes results.csv next to labels.csv, then deletes the test account's data.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(appDir, 'package.json'));
const { createClient } = require('@supabase/supabase-js');

const folder = process.argv[2];
if (!folder) {
  console.error('Usage: node scripts/extraction-accuracy.mjs path/to/invoices');
  process.exit(1);
}

// ---- Config and labels -------------------------------------------------------

function readEnv(path) {
  return Object.fromEntries(readFileSync(path, 'utf8').split('\n')
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
}

function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = [];
    let cur = '', quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') { cells.push(cur); cur = ''; }
      else cur += ch;
    }
    cells.push(cur);
    rows.push(cells.map((c) => c.trim()));
  }
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.toLowerCase(), r[i] ?? ''])));
}

const env = readEnv(join(appDir, '.env.local'));
const url = env.EXPO_PUBLIC_SUPABASE_URL;
const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error('Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local first.');
  process.exit(1);
}

let labels;
try {
  labels = parseCsv(readFileSync(join(folder, 'labels.csv'), 'utf8'));
} catch {
  console.error(`Couldn't read ${join(folder, 'labels.csv')}. See the top of this script for the format.`);
  process.exit(1);
}
const photos = new Set(readdirSync(folder));
const missing = labels.filter((l) => !photos.has(l.file));
if (missing.length) {
  console.error(`These files are in labels.csv but not in the folder: ${missing.map((m) => m.file).join(', ')}`);
  process.exit(1);
}

// ---- Comparing answers -------------------------------------------------------

const SUFFIXES = /\b(inc|llc|ltd|co|corp|company|incorporated|the)\b/g;
const normVendor = (s) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').replace(SUFFIXES, ' ').replace(/\s+/g, ' ').trim();
const vendorCorrect = (got, want) => {
  const g = normVendor(got), w = normVendor(want);
  return !!g && !!w && (g === w || g.includes(w) || w.includes(g));
};
const dateCorrect = (got, want) => !!got && got === want;
const totalCorrect = (got, want) => got !== '' && Math.abs(Number(got) - Number(want)) < 0.005;
const isYes = (v) => /^(y|yes|true|1|handwritten)$/i.test(v);

const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.heic': 'image/heic', '.pdf': 'application/pdf' };

// ---- Run ---------------------------------------------------------------------

const mem = new Map();
const db = createClient(url, key, {
  auth: { storage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) } },
});
const { data: signIn, error: signInError } = await db.auth.signInAnonymously();
if (signInError) {
  console.error('Sign-in failed:', signInError.message);
  process.exit(1);
}
const userId = signIn.user.id;

const results = [];
console.log(`Reading ${labels.length} invoices…\n`);
for (const [i, label] of labels.entries()) {
  const ext = extname(label.file).toLowerCase();
  const scanId = randomUUID();
  const path = `${userId}/${scanId}${ext === '.jpeg' ? '.jpg' : ext}`;
  const started = Date.now();
  let result = null, error = '';
  try {
    const up = await db.storage.from('invoices').upload(path, readFileSync(join(folder, label.file)), { contentType: TYPES[ext] ?? 'image/jpeg' });
    if (up.error) throw new Error(`upload: ${up.error.message}`);
    const ins = await db.from('invoice_scans').insert({ id: scanId, photo_path: path });
    if (ins.error) throw new Error(`scan row: ${ins.error.message}`);
    const { data, error: fnError } = await db.functions.invoke('extract-invoice', { body: { scanId } });
    if (fnError) {
      let body = '';
      try { body = (await fnError.context.json()).error; } catch { /* not JSON */ }
      throw new Error(body || fnError.message);
    }
    result = data;
  } catch (e) {
    error = e.message;
    if (/scan limit/i.test(error)) {
      console.error(`\nStopped: ${error}. Raise it with: npx supabase secrets set DAILY_SCAN_LIMIT=100`);
      break;
    }
  }
  const seconds = (Date.now() - started) / 1000;
  const r = result ?? { vendor: '', date: '', cost: '', unsure: [] };
  const row = {
    file: label.file,
    handwritten: isYes(label.handwritten),
    seconds,
    error,
    vendor: { got: r.vendor, want: label.vendor, ok: vendorCorrect(r.vendor, label.vendor), flagged: r.unsure.includes('vendor') },
    date: { got: r.date, want: label.date, ok: dateCorrect(r.date, label.date), flagged: r.unsure.includes('date') },
    total: { got: r.cost, want: label.total, ok: totalCorrect(r.cost, label.total), flagged: r.unsure.includes('cost') },
  };
  results.push(row);
  const mark = (f) => (row[f].ok ? '✓' : row[f].flagged ? '⚑' : '✗');
  console.log(`${String(i + 1).padStart(3)}. ${label.file.padEnd(28)} vendor ${mark('vendor')}  date ${mark('date')}  total ${mark('total')}  ${seconds.toFixed(1)}s${error ? `  ERROR: ${error}` : ''}`);
}

// ---- Report ------------------------------------------------------------------

const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '—');
const FIELDS = ['vendor', 'date', 'total'];
function summary(rows, name) {
  if (!rows.length) return;
  const cells = FIELDS.map((f) => `${f} ${pct(rows.filter((r) => r[f].ok).length, rows.length)}`);
  const all = rows.length * FIELDS.length;
  const right = rows.reduce((n, r) => n + FIELDS.filter((f) => r[f].ok).length, 0);
  console.log(`${name.padEnd(12)} (${rows.length}) ${cells.join('  ')}   all key fields ${pct(right, all)}`);
}
console.log('\nAccuracy (✓ correct, ⚑ wrong but flagged for the user to check, ✗ wrong and not flagged)');
summary(results, 'All');
summary(results.filter((r) => !r.handwritten), 'Printed');
summary(results.filter((r) => r.handwritten), 'Handwritten');

const wrong = results.flatMap((r) => FIELDS.filter((f) => !r[f].ok).map((f) => r[f]));
console.log(`\nWrong fields flagged for checking: ${pct(wrong.filter((w) => w.flagged).length, wrong.length)} (${wrong.filter((w) => w.flagged).length} of ${wrong.length})`);
const times = results.filter((r) => !r.error).map((r) => r.seconds).sort((a, b) => a - b);
if (times.length) console.log(`Reading time: median ${times[Math.floor(times.length / 2)].toFixed(1)}s, slowest ${times[times.length - 1].toFixed(1)}s`);
console.log('R2 targets: ≥ 85% of vendor, date and total correct on printed invoices; ≥ 60% on handwritten.');

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const out = [
  ['file', 'handwritten', 'seconds', 'error',
    ...FIELDS.flatMap((f) => [`${f}_expected`, `${f}_read`, `${f}_correct`, `${f}_flagged`])].join(','),
  ...results.map((r) => [r.file, r.handwritten ? 'yes' : 'no', r.seconds.toFixed(2), r.error,
    ...FIELDS.flatMap((f) => [r[f].want, r[f].got, r[f].ok ? 'yes' : 'no', r[f].flagged ? 'yes' : 'no'])].map(csvCell).join(',')),
].join('\n');
writeFileSync(join(folder, 'results.csv'), out + '\n');
console.log(`\nSaved ${join(folder, 'results.csv')}`);

// Clean up the test account's scans and photos.
await db.from('invoice_scans').delete().not('id', 'is', null);
const { data: files } = await db.storage.from('invoices').list(userId, { limit: 1000 });
if (files?.length) await db.storage.from('invoices').remove(files.map((f) => `${userId}/${f.name}`));
