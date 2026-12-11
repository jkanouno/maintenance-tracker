export type Property = {
  id: string;
  name: string;
};

export type Item = {
  id: string;
  name: string;
  propertyId: string;
  location?: string;
};

export type ServiceRecord = {
  id: string;
  itemId: string;
  date: string; // YYYY-MM-DD
  vendor: string;
  cost: number | null;
  work: string;
  paidByWarranty?: boolean;
  photoUri?: string;
};

export type DocumentKind = 'warranty' | 'ownership' | 'receipt';

export type PaperDocument = {
  id: string;
  kind: DocumentKind;
  title: string;
  detail: string;
  itemId?: string;
  expires?: string; // YYYY-MM-DD, warranties only
  covers?: string[];
  remind?: boolean;
  /** Photo of the paper document: a local URI (demo) or a storage path (backend). */
  fileUri?: string;
};

export type NewDocument = {
  kind: DocumentKind;
  title: string;
  detail: string;
  itemId?: string;
  expires?: string;
  covers: string[];
  remind: boolean;
  fileUri?: string;
};

export type Reminder = {
  id: string;
  itemId: string;
  label: string;
  due: string; // YYYY-MM-DD
};

/** Fields read from an invoice photo, before the user checks them. */
export type ExtractedInvoice = {
  vendor: string;
  date: string; // YYYY-MM-DD
  cost: string;
  work: string;
  suggestedItemId: string | null;
  /** Fields the reader wasn't sure about; the confirm screen flags these. */
  unsure: ('vendor' | 'date' | 'cost' | 'work')[];
};

export type PendingCapture = {
  photoUri: string;
  itemIdHint?: string;
  /** Set when the backend read the photo: the uploaded file and its invoice_scans row. */
  photoPath?: string;
  scanId?: string;
  status: 'reading' | 'ready' | 'failed';
  result?: ExtractedInvoice;
  /** Technical reason when status is 'failed', shown small on the error screen. */
  error?: string;
};
