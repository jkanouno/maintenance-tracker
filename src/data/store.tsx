// App state.
//
// Two modes:
//  - "cloud": Supabase is configured (.env.local). Data loads from and saves to the
//    database, so it survives restarts. Photos are uploaded to private storage.
//  - "demo": no keys. Example data lives in memory and resets when the app restarts.
//
// Every change goes through an action below. In cloud mode an action saves to the
// database first and only updates the screen once the save worked; if it fails, the
// screen stays as it was and a message explains what happened.

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';

import { daysUntil } from '@/lib/dates';
import { isBackendConfigured } from '@/lib/supabase';
import * as api from '@/services/api';
import { extractInvoice } from '@/services/extraction';
import { askForNotifications, configureNotifications, syncNotifications } from '@/services/notifications';
import { textSizeOptions, type TextSizeId } from '@/theme';

import { seedDocuments, seedItems, seedProperties, seedRecords, seedReminders } from './seed';
import type {
  Item, NewDocument, PaperDocument, PendingCapture, Property, Reminder, ServiceRecord,
} from './types';

let nextId = 1;
const newId = (prefix: string) => `${prefix}-${Date.now()}-${nextId++}`;

export type DataMode = 'cloud' | 'demo';
export type LoadStatus = 'loading' | 'ready' | 'error';

/** A record to save. `photoUri` may be a local photo (uploaded in cloud mode) or an existing storage path. */
export type RecordInput = Omit<ServiceRecord, 'id'> & { scanId?: string };

type AppState = {
  status: LoadStatus;
  loadError: string | null;
  mode: DataMode;
  /** A message for the banner at the top of the screen, e.g. a save that failed. */
  notice: string | null;
  dismissNotice: () => void;
  retryLoad: () => void;
  /** Switch to in-memory example data (e.g. when offline during a demo). */
  switchToDemoData: () => void;

  properties: Property[];
  items: Item[];
  records: ServiceRecord[];
  documents: PaperDocument[];
  reminders: Reminder[];
  pending: PendingCapture | null;
  textSize: TextSizeId;
  textScale: number;
  setTextSize: (id: TextSizeId) => void;

  /** First run with an empty account: create the "Home" and "Vehicles" groups. */
  setUpHome: () => Promise<void>;
  /** First run with an empty account: fill it with the example home (for testing). */
  loadExampleData: () => Promise<void>;
  /**
   * For testing: cloud mode deletes everything in this account and returns to the
   * Welcome screen; demo mode restores the original example data.
   */
  startOver: () => Promise<void>;

  addItem: (name: string, propertyId: string, location?: string) => Promise<Item>;
  updateItem: (id: string, changes: Partial<Omit<Item, 'id'>>) => Promise<void>;
  /** Deletes the item with its records and reminders. Its documents stay, unlinked. */
  deleteItem: (id: string) => Promise<void>;

  addRecord: (record: RecordInput) => Promise<ServiceRecord>;
  updateRecord: (id: string, changes: Partial<RecordInput>) => Promise<void>;
  deleteRecord: (id: string) => Promise<void>;

  addReminder: (reminder: Omit<Reminder, 'id'> & { sourceRecordId?: string }) => Promise<void>;
  /** "Done": the reminder disappears from the app (cloud mode keeps it with a done date). */
  completeReminder: (id: string) => Promise<void>;
  deleteReminder: (id: string) => Promise<void>;

  addDocument: (doc: NewDocument) => Promise<PaperDocument>;
  updateDocument: (documentId: string, changes: NewDocument) => Promise<void>;
  toggleDocumentReminder: (documentId: string) => Promise<void>;
  deleteDocument: (documentId: string) => Promise<void>;

  startCapture: (photoUri: string, itemIdHint?: string) => void;
  clearCapture: () => void;
};

const AppContext = createContext<AppState | null>(null);

/** True for a photo still on the device (or a full URL); false for a storage path like "user/file.jpg". */
export function isLocalUri(uri: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(uri);
}

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/network|fetch|failed to fetch|offline|timed? ?out/i.test(msg)) {
    return 'Check your internet connection and try again.';
  }
  return 'Please try again.';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<DataMode>(isBackendConfigured ? 'cloud' : 'demo');
  const [status, setStatus] = useState<LoadStatus>(isBackendConfigured ? 'loading' : 'ready');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [properties, setProperties] = useState<Property[]>(isBackendConfigured ? [] : seedProperties);
  const [items, setItems] = useState<Item[]>(isBackendConfigured ? [] : seedItems);
  const [records, setRecords] = useState<ServiceRecord[]>(isBackendConfigured ? [] : seedRecords);
  const [documents, setDocuments] = useState<PaperDocument[]>(isBackendConfigured ? [] : seedDocuments);
  const [reminders, setReminders] = useState<Reminder[]>(isBackendConfigured ? [] : seedReminders);
  const [pending, setPending] = useState<PendingCapture | null>(null);
  const [textSize, setTextSize] = useState<TextSizeId>('standard');

  const cloud = mode === 'cloud';

  // ---- Loading ---------------------------------------------------------------

  const applySnapshot = useCallback((s: api.Snapshot) => {
    setProperties(s.properties);
    setItems(s.items);
    setRecords(s.records);
    setDocuments(s.documents);
    setReminders(s.reminders);
  }, []);

  // Loads everything from Supabase on start. "Try again" bumps loadAttempt to re-run it.
  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    if (!isBackendConfigured) return;
    let cancelled = false;
    api.ensureSession()
      .then(() => api.fetchSnapshot())
      .then(
        (snapshot) => {
          if (cancelled) return;
          applySnapshot(snapshot);
          setMode('cloud');
          setLoadError(null);
          setStatus('ready');
        },
        (err: unknown) => {
          if (cancelled) return;
          console.warn('Loading records failed:', err);
          setLoadError(err instanceof Error ? err.message : String(err));
          setStatus('error');
        },
      );
    return () => {
      cancelled = true;
    };
  }, [loadAttempt, applySnapshot]);

  const retryLoad = useCallback(() => {
    setStatus('loading');
    setLoadError(null);
    setLoadAttempt((n) => n + 1);
  }, []);

  const switchToDemoData = useCallback(() => {
    setMode('demo');
    applySnapshot({ properties: seedProperties, items: seedItems, records: seedRecords, documents: seedDocuments, reminders: seedReminders });
    setStatus('ready');
  }, [applySnapshot]);

  // ---- Phone notifications (kept in sync with reminders and warranties) --------

  useEffect(() => {
    configureNotifications();
  }, []);

  const syncChain = useRef(Promise.resolve());
  useEffect(() => {
    if (status !== 'ready') return;
    syncChain.current = syncChain.current
      .then(() => syncNotifications(reminders, documents, items))
      .catch((err) => console.warn('Scheduling notifications failed:', err));
  }, [status, reminders, documents, items]);

  // ---- Helpers -----------------------------------------------------------------

  /** Runs a save; on failure shows a banner and rethrows so the screen can stay put. */
  const save = useCallback(async <T,>(what: string, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      console.warn(`${what} failed:`, err);
      setNotice(`${what} didn't save. ${friendlyError(err)}`);
      throw err;
    }
  }, []);

  /** Uploads a local photo in cloud mode; storage paths and demo-mode URIs pass through. */
  const storePhoto = useCallback(
    async (uri: string | undefined, bucket: api.Bucket): Promise<string | undefined> => {
      if (!uri || !cloud || !isLocalUri(uri)) return uri;
      return api.uploadFile(uri, bucket);
    },
    [cloud],
  );

  // ---- First run -----------------------------------------------------------------

  const setUpHome = useCallback(() => save('Setting up your home', async () => {
    if (!cloud) return;
    const home = await api.createProperty('Home');
    const vehicles = await api.createProperty('Vehicles');
    setProperties([home, vehicles]);
  }), [cloud, save]);

  const loadExampleData = useCallback(() => save('Loading example data', async () => {
    if (!cloud) return;
    await api.loadDemoData();
    applySnapshot(await api.fetchSnapshot());
  }), [cloud, save, applySnapshot]);

  const startOver = useCallback(() => save('Starting over', async () => {
    if (cloud) {
      await api.deleteAllMyData();
      applySnapshot({ properties: [], items: [], records: [], documents: [], reminders: [] });
    } else {
      applySnapshot({ properties: seedProperties, items: seedItems, records: seedRecords, documents: seedDocuments, reminders: seedReminders });
    }
    setPending(null);
  }), [cloud, save, applySnapshot]);

  // ---- Items ---------------------------------------------------------------------

  const addItem = useCallback((name: string, propertyId: string, location?: string) => save('The new item', async () => {
    const item = cloud
      ? await api.createItem(name, propertyId, location?.trim() || undefined)
      : { id: newId('item'), name: name.trim(), propertyId, location: location?.trim() || undefined };
    setItems((prev) => [...prev, item]);
    return item;
  }), [cloud, save]);

  const updateItem = useCallback((id: string, changes: Partial<Omit<Item, 'id'>>) => save('Your changes', async () => {
    if (cloud) await api.updateItem(id, changes);
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...changes } : i)));
  }), [cloud, save]);

  // Mirrors the database: records and reminders are deleted with the item,
  // documents are kept but no longer linked to it.
  const deleteItem = useCallback((id: string) => save('Deleting the item', async () => {
    if (cloud) await api.deleteItem(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
    setRecords((prev) => prev.filter((r) => r.itemId !== id));
    setReminders((prev) => prev.filter((r) => r.itemId !== id));
    setDocuments((prev) => prev.map((d) => (d.itemId === id ? { ...d, itemId: undefined } : d)));
  }), [cloud, save]);

  // ---- Service records ----------------------------------------------------------------

  const addRecord = useCallback((input: RecordInput) => save('The record', async () => {
    const photo = await storePhoto(input.photoUri, 'invoices');
    const { scanId, ...rest } = input;
    const record = cloud
      ? await api.createRecord({ ...rest, photoPath: photo, scanId })
      : { ...rest, photoUri: photo, id: newId('rec') };
    setRecords((prev) => [...prev, record]);
    return record;
  }), [cloud, save, storePhoto]);

  const updateRecord = useCallback((id: string, changes: Partial<RecordInput>) => save('Your changes', async () => {
    const { scanId: _scanId, photoUri, ...rest } = changes;
    const hasPhotoChange = 'photoUri' in changes;
    const photo = hasPhotoChange ? await storePhoto(photoUri, 'invoices') : undefined;
    if (cloud) {
      await api.updateRecord(id, hasPhotoChange ? { ...rest, photoPath: photo ?? null } : rest);
    }
    setRecords((prev) => prev.map((r) => (r.id === id ? { ...r, ...rest, ...(hasPhotoChange ? { photoUri: photo } : {}) } : r)));
  }), [cloud, save, storePhoto]);

  const deleteRecord = useCallback((id: string) => save('Deleting the record', async () => {
    if (cloud) await api.deleteRecord(id);
    setRecords((prev) => prev.filter((r) => r.id !== id));
  }), [cloud, save]);

  // ---- Reminders ----------------------------------------------------------------------

  const addReminder = useCallback((input: Omit<Reminder, 'id'> & { sourceRecordId?: string }) => save('The reminder', async () => {
    void askForNotifications().catch(() => false); // first time only: the system permission prompt
    const reminder = cloud
      ? await api.createReminder(input)
      : { id: newId('rem'), itemId: input.itemId, label: input.label, due: input.due };
    setReminders((prev) => [...prev, reminder]);
  }), [cloud, save]);

  const completeReminder = useCallback((id: string) => save('Marking the reminder done', async () => {
    if (cloud) await api.completeReminder(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
  }), [cloud, save]);

  const deleteReminder = useCallback((id: string) => save('Removing the reminder', async () => {
    if (cloud) await api.deleteReminder(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
  }), [cloud, save]);

  // ---- Documents ----------------------------------------------------------------------

  const addDocument = useCallback((input: NewDocument) => save('The document', async () => {
    if (input.remind) void askForNotifications().catch(() => false);
    const file = await storePhoto(input.fileUri, 'documents');
    const doc = cloud
      ? await api.createDocument({ ...input, filePath: file })
      : { ...input, fileUri: file, id: newId('doc') };
    setDocuments((prev) => [...prev, doc]);
    return doc;
  }), [cloud, save, storePhoto]);

  const updateDocument = useCallback((documentId: string, input: NewDocument) => save('Your changes', async () => {
    if (input.remind) void askForNotifications().catch(() => false);
    const file = await storePhoto(input.fileUri, 'documents');
    const doc = cloud
      ? await api.updateDocument(documentId, { ...input, filePath: file })
      : { ...input, fileUri: file, id: documentId };
    setDocuments((prev) => prev.map((d) => (d.id === documentId ? doc : d)));
  }), [cloud, save, storePhoto]);

  const toggleDocumentReminder = useCallback((documentId: string) => save('The reminder', async () => {
    const doc = documents.find((d) => d.id === documentId);
    if (!doc) return;
    const remind = !doc.remind;
    if (remind) void askForNotifications().catch(() => false);
    if (cloud) await api.setDocumentReminder(documentId, remind);
    setDocuments((prev) => prev.map((d) => (d.id === documentId ? { ...d, remind } : d)));
  }), [cloud, save, documents]);

  const deleteDocument = useCallback((documentId: string) => save('Deleting the document', async () => {
    if (cloud) await api.deleteDocument(documentId);
    setDocuments((prev) => prev.filter((d) => d.id !== documentId));
  }), [cloud, save]);

  // ---- Invoice capture ------------------------------------------------------------------

  const startCapture = useCallback((photoUri: string, itemIdHint?: string) => {
    setPending({ photoUri, itemIdHint, status: 'reading' });
    extractInvoice(photoUri, itemIdHint).then(
      ({ result, scanId, photoPath }) =>
        setPending((cur) => (cur?.photoUri === photoUri ? { ...cur, status: 'ready', result, scanId, photoPath } : cur)),
      (err: unknown) => {
        const error = err instanceof Error ? err.message : String(err);
        console.warn('Invoice reading failed:', error);
        setPending((cur) => (cur?.photoUri === photoUri ? { ...cur, status: 'failed', error } : cur));
      },
    );
  }, []);

  const clearCapture = useCallback(() => setPending(null), []);
  const dismissNotice = useCallback(() => setNotice(null), []);

  const value = useMemo<AppState>(
    () => ({
      status, loadError, mode, notice, dismissNotice, retryLoad, switchToDemoData,
      properties, items, records, documents, reminders, pending, textSize,
      textScale: textSizeOptions.find((o) => o.id === textSize)?.scale ?? 1,
      setTextSize, setUpHome, loadExampleData, startOver,
      addItem, updateItem, deleteItem, addRecord, updateRecord, deleteRecord, addReminder,
      completeReminder, deleteReminder, addDocument, updateDocument, toggleDocumentReminder, deleteDocument,
      startCapture, clearCapture,
    }),
    [status, loadError, mode, notice, dismissNotice, retryLoad, switchToDemoData,
      properties, items, records, documents, reminders, pending, textSize, setUpHome, loadExampleData, startOver,
      addItem, updateItem, deleteItem, addRecord, updateRecord, deleteRecord, addReminder,
      completeReminder, deleteReminder, addDocument, updateDocument, toggleDocumentReminder, deleteDocument,
      startCapture, clearCapture],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}

// ---- Derived data helpers -------------------------------------------------

export function recordsFor(records: ServiceRecord[], itemId: string): ServiceRecord[] {
  return records
    .filter((r) => r.itemId === itemId)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function lastRecord(records: ServiceRecord[], itemId: string): ServiceRecord | undefined {
  return recordsFor(records, itemId)[0];
}

export function documentsFor(documents: PaperDocument[], itemId: string): PaperDocument[] {
  return documents.filter((d) => d.itemId === itemId);
}

export function warrantyFor(documents: PaperDocument[], itemId: string): PaperDocument | undefined {
  return documents.find((d) => d.kind === 'warranty' && d.itemId === itemId && d.expires && daysUntil(d.expires) >= 0);
}

/** Warranties that end within this many days count as "ending soon". */
export const ENDING_SOON_DAYS = 60;
/** Reminders due within this many days show on Home. */
export const REMINDER_WINDOW_DAYS = 30;

export function endingSoon(documents: PaperDocument[]): PaperDocument[] {
  return documents
    .filter((d) => d.kind === 'warranty' && d.expires)
    .filter((d) => {
      const days = daysUntil(d.expires!);
      return days >= 0 && days <= ENDING_SOON_DAYS;
    })
    .sort((a, b) => (a.expires! < b.expires! ? -1 : 1));
}

export function dueReminders(reminders: Reminder[]): Reminder[] {
  return reminders
    .filter((r) => daysUntil(r.due) <= REMINDER_WINDOW_DAYS)
    .sort((a, b) => (a.due < b.due ? -1 : 1));
}

export function formatCost(cost: number | null): string {
  if (cost === null) return '—';
  const [whole, cents] = cost.toFixed(2).split('.');
  return `$${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
}

export function parseCost(input: string): number | null {
  const cleaned = input.replace(/[$,\s]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}
