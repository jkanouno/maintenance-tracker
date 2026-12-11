// Data access for the Supabase backend. Each function maps between database rows
// (snake_case) and the app's types in src/data/types.ts, so screens never see SQL names.
//
// The store (src/data/store.tsx) calls these when Supabase is configured. Row-level
// security means every query only returns the signed-in user's own rows, so there are
// no owner_id filters here.

import { randomUUID } from 'expo-crypto';

import { requireSupabase } from '@/lib/supabase';
import type {
  ExtractedInvoice, Item, NewDocument, PaperDocument, Property, Reminder, ServiceRecord,
} from '@/data/types';

export type Bucket = 'invoices' | 'documents';

// ---- Rows as stored in Postgres -----------------------------------------------

type PropertyRow = { id: string; name: string };
type ItemRow = { id: string; property_id: string; name: string; location: string | null };
type RecordRow = {
  id: string; item_id: string; service_date: string; vendor: string; cost: string | number | null;
  work: string; paid_by_warranty: boolean; photo_path: string | null;
};
type DocumentRow = {
  id: string; item_id: string | null; kind: PaperDocument['kind']; title: string; detail: string;
  expires_on: string | null; covers: string[]; remind: boolean; file_path: string | null;
};
type ReminderRow = { id: string; item_id: string; label: string; due_on: string; done_at: string | null };

const PROPERTY_COLS = 'id, name';
const ITEM_COLS = 'id, property_id, name, location';
const RECORD_COLS = 'id, item_id, service_date, vendor, cost, work, paid_by_warranty, photo_path';
const DOCUMENT_COLS = 'id, item_id, kind, title, detail, expires_on, covers, remind, file_path';
const REMINDER_COLS = 'id, item_id, label, due_on, done_at';

const toProperty = (r: PropertyRow): Property => ({ id: r.id, name: r.name });
const toItem = (r: ItemRow): Item => ({ id: r.id, propertyId: r.property_id, name: r.name, location: r.location ?? undefined });
const toRecord = (r: RecordRow): ServiceRecord => ({
  id: r.id,
  itemId: r.item_id,
  date: r.service_date,
  vendor: r.vendor,
  cost: r.cost === null ? null : Number(r.cost),
  work: r.work,
  paidByWarranty: r.paid_by_warranty,
  // A storage path in the "invoices" bucket. <StoredImage> turns it into a signed URL.
  photoUri: r.photo_path ?? undefined,
});
const toDocument = (r: DocumentRow): PaperDocument => ({
  id: r.id, itemId: r.item_id ?? undefined, kind: r.kind, title: r.title, detail: r.detail,
  expires: r.expires_on ?? undefined, covers: r.covers, remind: r.remind,
  fileUri: r.file_path ?? undefined,
});
const toReminder = (r: ReminderRow): Reminder => ({ id: r.id, itemId: r.item_id, label: r.label, due: r.due_on });

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

// ---- Session ----------------------------------------------------------------

/**
 * Makes sure there is a signed-in user. For now this signs in anonymously so testers
 * don't need an account; later, link an email with supabase.auth.updateUser({ email }).
 */
export async function ensureSession(): Promise<string> {
  const db = requireSupabase();
  const { data } = await db.auth.getSession();
  if (data.session) return data.session.user.id;
  const signIn = await db.auth.signInAnonymously();
  if (signIn.error || !signIn.data.user) throw new Error(signIn.error?.message ?? 'Could not sign in');
  return signIn.data.user.id;
}

/** Fills the signed-in account with the demo home and items (no-op if it has data). */
export async function loadDemoData(): Promise<void> {
  check(await requireSupabase().rpc('seed_demo_data'));
}

/**
 * For testing: deletes everything the signed-in user owns (rows and uploaded files), so
 * the app goes back to the Welcome screen. Row-level security limits this to their data.
 */
export async function deleteAllMyData(): Promise<void> {
  const db = requireSupabase();
  const userId = await ensureSession();
  // Children before parents, so nothing is blocked by a foreign key.
  for (const table of ['reminders', 'service_records', 'documents', 'invoice_scans', 'items', 'properties']) {
    // PostgREST requires a filter on delete; "id is not null" matches every row the user can see.
    check(await db.from(table).delete().not('id', 'is', null));
  }
  for (const bucket of ['invoices', 'documents'] as const) {
    const list = await db.storage.from(bucket).list(userId, { limit: 1000 });
    const files = check(list) ?? [];
    if (files.length) {
      check(await db.storage.from(bucket).remove(files.map((f) => `${userId}/${f.name}`)));
    }
  }
}

// ---- Reads ------------------------------------------------------------------

export type Snapshot = {
  properties: Property[];
  items: Item[];
  records: ServiceRecord[];
  documents: PaperDocument[];
  reminders: Reminder[];
};

export async function fetchSnapshot(): Promise<Snapshot> {
  const db = requireSupabase();
  const [p, i, r, d, m] = await Promise.all([
    db.from('properties').select(PROPERTY_COLS).order('created_at'),
    db.from('items').select(ITEM_COLS).order('created_at'),
    db.from('service_records').select(RECORD_COLS),
    db.from('documents').select(DOCUMENT_COLS).order('created_at'),
    db.from('reminders').select(REMINDER_COLS).is('done_at', null),
  ]);
  return {
    properties: check<PropertyRow[]>(p).map(toProperty),
    items: check<ItemRow[]>(i).map(toItem),
    records: check<RecordRow[]>(r).map(toRecord),
    documents: check<DocumentRow[]>(d).map(toDocument),
    reminders: check<ReminderRow[]>(m).map(toReminder),
  };
}

/** Short-lived URL for showing a file stored in a private bucket. */
export async function photoUrl(path: string, bucket: Bucket = 'invoices'): Promise<string> {
  const res = await requireSupabase().storage.from(bucket).createSignedUrl(path, 60 * 60);
  return check(res).signedUrl;
}

// ---- Files --------------------------------------------------------------------

/** Works out PNG vs JPEG (etc.) from a data: URI, the file extension, or the fetched type. */
function fileType(uri: string, fetchedType: string): { contentType: string; extension: string } {
  const fromData = uri.match(/^data:([^;,]+)/)?.[1];
  const fromExt = uri.split('?')[0].match(/\.(png|jpe?g|heic|pdf)$/i)?.[1]?.toLowerCase();
  const type = fromData ?? (fromExt ? EXT_TO_TYPE[fromExt] : undefined) ??
    (fetchedType.startsWith('image/') || fetchedType === 'application/pdf' ? fetchedType : 'image/jpeg');
  return { contentType: type, extension: TYPE_TO_EXT[type] ?? 'jpg' };
}
const EXT_TO_TYPE: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', heic: 'image/heic', pdf: 'application/pdf' };
const TYPE_TO_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/heic': 'heic', 'application/pdf': 'pdf' };

/**
 * Uploads a local photo (file://, content://, blob: or data: URI) to "<user id>/<name>.<ext>"
 * in a private bucket and returns its storage path.
 */
export async function uploadFile(localUri: string, bucket: Bucket, name: string = randomUUID()): Promise<string> {
  const userId = await ensureSession();
  // React Native's fetch can read local file:// and content:// URIs; browsers can read blob:/data: URIs.
  const response = await fetch(localUri);
  const bytes = await response.arrayBuffer();
  const { contentType, extension } = fileType(localUri, response.headers.get('content-type') ?? '');
  const path = `${userId}/${name}.${extension}`;
  check(await requireSupabase().storage.from(bucket).upload(path, bytes, { contentType }));
  return path;
}

// ---- Properties & items ---------------------------------------------------------

export async function createProperty(name: string): Promise<Property> {
  const res = await requireSupabase().from('properties').insert({ name }).select(PROPERTY_COLS).single();
  return toProperty(check<PropertyRow>(res));
}

export async function createItem(name: string, propertyId: string, location?: string): Promise<Item> {
  const res = await requireSupabase()
    .from('items')
    .insert({ name: name.trim(), property_id: propertyId, location: location ?? null })
    .select(ITEM_COLS)
    .single();
  return toItem(check<ItemRow>(res));
}

export async function updateItem(id: string, changes: Partial<Omit<Item, 'id'>>): Promise<Item> {
  const row: Record<string, unknown> = {};
  if (changes.name !== undefined) row.name = changes.name.trim();
  if (changes.propertyId !== undefined) row.property_id = changes.propertyId;
  if ('location' in changes) row.location = changes.location ?? null;
  const res = await requireSupabase().from('items').update(row).eq('id', id).select(ITEM_COLS).single();
  return toItem(check<ItemRow>(res));
}

/** The database deletes the item's records and reminders and unlinks its documents. */
export async function deleteItem(id: string): Promise<void> {
  check(await requireSupabase().from('items').delete().eq('id', id));
}

// ---- Service records -------------------------------------------------------------

export type NewRecord = Omit<ServiceRecord, 'id' | 'photoUri'> & {
  photoPath?: string;
  scanId?: string;
};

export async function createRecord(input: NewRecord): Promise<ServiceRecord> {
  const res = await requireSupabase()
    .from('service_records')
    .insert({
      item_id: input.itemId,
      service_date: input.date,
      vendor: input.vendor,
      cost: input.cost,
      work: input.work,
      paid_by_warranty: input.paidByWarranty ?? false,
      photo_path: input.photoPath ?? null,
      source: input.scanId ? 'scan' : 'manual',
      scan_id: input.scanId ?? null,
    })
    .select(RECORD_COLS)
    .single();
  return toRecord(check<RecordRow>(res));
}

export async function updateRecord(
  id: string,
  changes: Partial<Omit<ServiceRecord, 'id' | 'photoUri'>> & { photoPath?: string | null },
): Promise<ServiceRecord> {
  const row: Record<string, unknown> = {};
  if (changes.itemId !== undefined) row.item_id = changes.itemId;
  if (changes.date !== undefined) row.service_date = changes.date;
  if (changes.vendor !== undefined) row.vendor = changes.vendor;
  if ('cost' in changes) row.cost = changes.cost ?? null;
  if (changes.work !== undefined) row.work = changes.work;
  if (changes.paidByWarranty !== undefined) row.paid_by_warranty = changes.paidByWarranty;
  if ('photoPath' in changes) row.photo_path = changes.photoPath ?? null;
  const res = await requireSupabase().from('service_records').update(row).eq('id', id).select(RECORD_COLS).single();
  return toRecord(check<RecordRow>(res));
}

export async function deleteRecord(id: string): Promise<void> {
  check(await requireSupabase().from('service_records').delete().eq('id', id));
}

// ---- Reminders --------------------------------------------------------------------

export async function createReminder(input: Omit<Reminder, 'id'> & { sourceRecordId?: string }): Promise<Reminder> {
  const res = await requireSupabase()
    .from('reminders')
    .insert({ item_id: input.itemId, label: input.label, due_on: input.due, source_record_id: input.sourceRecordId ?? null })
    .select(REMINDER_COLS)
    .single();
  return toReminder(check<ReminderRow>(res));
}

/** Marks a reminder as done. It stays in the database (with done_at) but no longer shows. */
export async function completeReminder(id: string): Promise<void> {
  check(await requireSupabase().from('reminders').update({ done_at: new Date().toISOString() }).eq('id', id));
}

export async function deleteReminder(id: string): Promise<void> {
  check(await requireSupabase().from('reminders').delete().eq('id', id));
}

// ---- Documents --------------------------------------------------------------------

export async function createDocument(input: Omit<NewDocument, 'fileUri'> & { filePath?: string }): Promise<PaperDocument> {
  const res = await requireSupabase()
    .from('documents')
    .insert({
      item_id: input.itemId ?? null,
      kind: input.kind,
      title: input.title,
      detail: input.detail,
      expires_on: input.expires ?? null,
      covers: input.covers,
      remind: input.remind,
      file_path: input.filePath ?? null,
    })
    .select(DOCUMENT_COLS)
    .single();
  return toDocument(check<DocumentRow>(res));
}

export async function updateDocument(
  id: string,
  input: Omit<NewDocument, 'fileUri'> & { filePath?: string },
): Promise<PaperDocument> {
  const res = await requireSupabase()
    .from('documents')
    .update({
      item_id: input.itemId ?? null,
      kind: input.kind,
      title: input.title,
      detail: input.detail,
      expires_on: input.expires ?? null,
      covers: input.covers,
      remind: input.remind,
      file_path: input.filePath ?? null,
    })
    .eq('id', id)
    .select(DOCUMENT_COLS)
    .single();
  return toDocument(check<DocumentRow>(res));
}

export async function setDocumentReminder(documentId: string, remind: boolean): Promise<void> {
  check(await requireSupabase().from('documents').update({ remind }).eq('id', documentId));
}

export async function deleteDocument(id: string): Promise<void> {
  check(await requireSupabase().from('documents').delete().eq('id', id));
}

// ---- Invoice scanning ---------------------------------------------------------

export type ScanResult = { scanId: string; photoPath: string; result: ExtractedInvoice };

/** The function returns { error } JSON on failure; supabase-js only says "non-2xx status", so read the body. */
async function functionErrorMessage(error: unknown): Promise<string | undefined> {
  const context = (error as { context?: Response } | null)?.context;
  if (context && typeof context.json === 'function') {
    try {
      const body = (await context.json()) as { error?: string };
      if (body?.error) return body.error;
    } catch {
      // Not JSON; fall back to the generic message.
    }
  }
  return error instanceof Error ? error.message : undefined;
}

/**
 * Uploads an invoice photo and asks the extract-invoice Edge Function to read it.
 * The photo goes to "<user id>/<scan id>.<ext>" so storage rules keep it private.
 */
export async function scanInvoice(photoUri: string, itemIdHint?: string): Promise<ScanResult> {
  const db = requireSupabase();
  const scanId = randomUUID();
  const photoPath = await uploadFile(photoUri, 'invoices', scanId);
  check(await db.from('invoice_scans').insert({ id: scanId, photo_path: photoPath }));

  const { data, error } = await db.functions.invoke<ExtractedInvoice>('extract-invoice', {
    body: { scanId, itemIdHint: itemIdHint ?? null },
  });
  if (error || !data) throw new Error(await functionErrorMessage(error) ?? 'Could not read the invoice');
  return { scanId, photoPath, result: data };
}
