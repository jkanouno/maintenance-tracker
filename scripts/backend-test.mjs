#!/usr/bin/env node
// Backend integration test.
//
// Runs every kind of save, edit and delete the app does against the real Supabase project,
// and checks the privacy rules (row-level security and private photo folders).
// Uses two fresh anonymous test accounts and deletes their data at the end.
// It does not call Amazon Textract, so it costs nothing. Use the accuracy script for scanning.
//
// Usage (from the paper-trail folder):
//   npm run test:backend

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(appDir, 'package.json'));
const { createClient } = require('@supabase/supabase-js');

const env = Object.fromEntries(readFileSync(join(appDir, '.env.local'), 'utf8').split('\n')
  .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
  .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const url = env.EXPO_PUBLIC_SUPABASE_URL;
const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error('Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local first.');
  process.exit(1);
}

const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}\n      ${e?.message ?? e}`);
  }
}
function ok(condition, message) {
  if (!condition) throw new Error(message);
}
// Supabase returns { data, error }; turn an error into a thrown exception.
async function must(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

// A real 1×1 PNG, standing in for an invoice photo.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const robin = client();
const other = client();
let robinId, otherId;
let property, item, record, reminder, doc;
const photoPath = () => `${robinId}/backend-test.png`;

console.log('Paper Trail backend test\n');

console.log('Accounts and privacy');
await check('Signs in as an anonymous test account', async () => {
  const data = await must(robin.auth.signInAnonymously());
  robinId = data.user.id;
  const data2 = await must(other.auth.signInAnonymously());
  otherId = data2.user.id;
  ok(robinId && otherId && robinId !== otherId, 'expected two different accounts');
});
await check('Signed-out visitors can\'t read any records', async () => {
  const { data, error } = await client().from('items').select('id');
  ok(error || (data ?? []).length === 0, 'a signed-out request returned rows');
});

console.log('\nItems');
await check('Adds a home', async () => {
  property = await must(robin.from('properties').insert({ name: 'Test home' }).select().single());
});
await check('Adds an item to the home', async () => {
  item = await must(robin.from('items').insert({ property_id: property.id, name: 'Furnace', location: 'Basement' }).select().single());
});
await check('Edits an item (rename and move)', async () => {
  const updated = await must(robin.from('items').update({ name: 'Gas furnace', location: 'Utility room' }).eq('id', item.id).select().single());
  ok(updated.name === 'Gas furnace' && updated.location === 'Utility room', 'changes were not saved');
});
await check('Rejects an item with a blank name', async () => {
  const { error } = await robin.from('items').insert({ property_id: property.id, name: '   ' });
  ok(error, 'a blank name was accepted');
});

console.log('\nPhotos');
await check('Uploads an invoice photo to the user\'s private folder', async () => {
  await must(robin.storage.from('invoices').upload(photoPath(), PNG, { contentType: 'image/png', upsert: true }));
});
await check('Opens the photo with a short-lived link', async () => {
  const data = await must(robin.storage.from('invoices').createSignedUrl(photoPath(), 60));
  const res = await fetch(data.signedUrl);
  ok(res.ok, `link returned ${res.status}`);
});
await check('Blocks uploading into another user\'s folder', async () => {
  const { error } = await robin.storage.from('invoices').upload(`${otherId}/sneaky.png`, PNG, { contentType: 'image/png' });
  ok(error, 'upload into someone else\'s folder was allowed');
});
await check('Another user can\'t open the photo', async () => {
  const { data, error } = await other.storage.from('invoices').createSignedUrl(photoPath(), 60);
  ok(error || !data?.signedUrl, 'another user got a link to the photo');
});

console.log('\nService records');
await check('Saves a service record with its photo', async () => {
  record = await must(robin.from('service_records').insert({
    item_id: item.id, service_date: '2026-03-12', vendor: 'Brightside Heating & Cooling',
    work: 'Igniter replaced', cost: 0, paid_by_warranty: true, photo_path: photoPath(),
  }).select().single());
});
await check('Edits a record', async () => {
  const updated = await must(robin.from('service_records').update({ cost: 165, paid_by_warranty: false }).eq('id', record.id).select().single());
  ok(Number(updated.cost) === 165 && !updated.paid_by_warranty, 'changes were not saved');
});
await check('Rejects a negative cost', async () => {
  const { error } = await robin.from('service_records').update({ cost: -5 }).eq('id', record.id);
  ok(error, 'a negative cost was accepted');
});

console.log('\nReminders');
await check('Adds a "do this again" reminder', async () => {
  reminder = await must(robin.from('reminders').insert({
    item_id: item.id, label: 'Furnace tune-up', due_on: '2027-03-12', source_record_id: record.id,
  }).select().single());
});
await check('Marks a reminder done', async () => {
  const updated = await must(robin.from('reminders').update({ done_at: new Date().toISOString() }).eq('id', reminder.id).select().single());
  ok(updated.done_at, 'reminder was not marked done');
});
await check('Removes a reminder', async () => {
  await must(robin.from('reminders').delete().eq('id', reminder.id));
  const left = await must(robin.from('reminders').select('id').eq('id', reminder.id));
  ok(left.length === 0, 'reminder is still there');
});

console.log('\nDocuments');
await check('Adds a warranty with what it covers', async () => {
  doc = await must(robin.from('documents').insert({
    item_id: item.id, kind: 'warranty', title: 'Furnace warranty', expires_on: '2029-01-09',
    covers: ['Replacement parts', 'Labor'],
  }).select().single());
  ok(doc.covers.length === 2, 'covered parts were not saved');
});
await check('Edits a warranty and turns on its reminder', async () => {
  const updated = await must(robin.from('documents').update({ remind: true, expires_on: '2029-06-30' }).eq('id', doc.id).select().single());
  ok(updated.remind && updated.expires_on === '2029-06-30', 'changes were not saved');
});

console.log('\nPrivacy between accounts');
await check('Another user sees none of these records', async () => {
  for (const table of ['properties', 'items', 'service_records', 'documents']) {
    const rows = await must(other.from(table).select('id'));
    ok(rows.length === 0, `another user can see ${table}`);
  }
});
await check('Another user can\'t add a record to this user\'s item', async () => {
  const { error } = await other.from('service_records').insert({ item_id: item.id, service_date: '2026-01-01', work: 'Fake repair' });
  ok(error, 'another user added a record');
});
await check('Another user can\'t delete this user\'s item', async () => {
  await other.from('items').delete().eq('id', item.id);
  const still = await must(robin.from('items').select('id').eq('id', item.id));
  ok(still.length === 1, 'the item was deleted by another user');
});

console.log('\nDeleting');
await check('Deleting an item removes its records but keeps its documents', async () => {
  await must(robin.from('items').delete().eq('id', item.id));
  const records = await must(robin.from('service_records').select('id').eq('item_id', item.id));
  const kept = await must(robin.from('documents').select('id, item_id').eq('id', doc.id));
  ok(records.length === 0, 'records were left behind');
  ok(kept.length === 1 && kept[0].item_id === null, 'the document was not kept');
});

console.log('\nExample data');
await check('"Load example data" fills in a sample home', async () => {
  await must(other.rpc('seed_demo_data'));
  const items = await must(other.from('items').select('id'));
  ok(items.length > 0, 'no example items were created');
});

// Clean up both test accounts' data.
for (const db of [robin, other]) {
  await db.from('documents').delete().not('id', 'is', null);
  await db.from('properties').delete().not('id', 'is', null);
  await db.from('invoice_scans').delete().not('id', 'is', null);
}
await robin.storage.from('invoices').remove([photoPath()]);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
