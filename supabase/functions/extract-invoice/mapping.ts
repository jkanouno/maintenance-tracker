// Turns Amazon Textract AnalyzeExpense output into the fields the app's
// "Check the details" screen needs. Pure functions only, so they can be unit tested
// without AWS (see mapping.test.ts).

/** Must match ExtractedInvoice in the app (src/data/types.ts). */
export type ExtractedInvoice = {
  vendor: string;
  date: string; // YYYY-MM-DD, or '' if unreadable
  cost: string; // "189.00", or '' if unreadable
  work: string;
  suggestedItemId: string | null;
  unsure: ("vendor" | "date" | "cost" | "work")[];
};

/** The small part of Textract's ExpenseDocument shape that we read. */
export type ExpenseField = {
  Type?: { Text?: string; Confidence?: number };
  LabelDetection?: { Text?: string; Confidence?: number };
  ValueDetection?: { Text?: string; Confidence?: number };
  GroupProperties?: { Types?: string[] }[];
};
export type ExpenseDocument = {
  SummaryFields?: ExpenseField[];
  LineItemGroups?: { LineItems?: { LineItemExpenseFields?: ExpenseField[] }[] }[];
};

export type ItemForMatching = { id: string; name: string };
export type VendorHistory = { vendor: string; item_id: string }[];

/** Fields read with less confidence than this (0–100) are flagged for the user to check. */
export const CONFIDENCE_THRESHOLD = 85;

type Found = { text: string; confidence: number };

function best(fields: ExpenseField[], types: string[], groupType?: string): Found | null {
  let top: Found | null = null;
  for (const f of fields) {
    const type = f.Type?.Text ?? "";
    if (!types.includes(type)) continue;
    if (groupType && !f.GroupProperties?.some((g) => g.Types?.includes(groupType))) continue;
    const text = f.ValueDetection?.Text?.trim();
    if (!text) continue;
    const confidence = Math.min(f.ValueDetection?.Confidence ?? 0, f.Type?.Confidence ?? 100);
    if (!top || confidence > top.confidence) top = { text, confidence };
  }
  return top;
}

export function mapExpense(
  doc: ExpenseDocument | undefined,
  items: ItemForMatching[],
  history: VendorHistory,
  itemIdHint?: string | null,
): ExtractedInvoice {
  const summary = doc?.SummaryFields ?? [];
  const unsure: ExtractedInvoice["unsure"] = [];

  const namedVendor = best(summary, ["VENDOR_NAME"]) ?? best(summary, ["NAME"], "VENDOR");
  // Fallback: many invoices print the business name right above its address, and Textract
  // reports that name as the *label* of the vendor address (e.g. "Service Provider").
  // Always flag this guess for the user to check.
  const labelVendor = namedVendor ? null : vendorFromAddressLabel(summary);
  const vendor = namedVendor ? tidyVendor(namedVendor.text) : labelVendor ?? "";
  if (!namedVendor || namedVendor.confidence < CONFIDENCE_THRESHOLD) unsure.push("vendor");

  const dateField = best(summary, ["INVOICE_RECEIPT_DATE", "ORDER_DATE"]);
  const date = dateField ? parseInvoiceDate(dateField.text) ?? "" : "";
  if (!date || dateField!.confidence < CONFIDENCE_THRESHOLD) unsure.push("date");

  const costField = best(summary, ["TOTAL"]) ?? best(summary, ["AMOUNT_PAID"]) ??
    best(summary, ["AMOUNT_DUE"]) ?? best(summary, ["SUBTOTAL"]);
  const cost = costField ? parseMoney(costField.text) ?? "" : "";
  if (!cost || costField!.confidence < CONFIDENCE_THRESHOLD) unsure.push("cost");

  const lines: Found[] = [];
  for (const group of doc?.LineItemGroups ?? []) {
    for (const line of group.LineItems ?? []) {
      const f = describeLine(line.LineItemExpenseFields ?? []);
      if (f && !lines.some((l) => l.text.toLowerCase() === f.text.toLowerCase())) lines.push(f);
    }
  }
  const work = lines.slice(0, 3).map((l) => sentenceCase(l.text)).join("; ");
  if (!work || lines.slice(0, 3).some((l) => l.confidence < CONFIDENCE_THRESHOLD)) unsure.push("work");

  const allText = [vendor, work, ...summary.map((f) => f.ValueDetection?.Text ?? "")].join(" ");
  const suggestedItemId = itemIdHint ?? suggestItem(allText, vendor, items, history);

  return { vendor, date, cost, work, suggestedItemId, unsure };
}

/** Labels that describe the address itself, so they can't be the business name. */
const GENERIC_ADDRESS_LABEL = /^(from|bill(ed)? from|remit( to)?|sold by|seller|vendor|supplier|address|company|business|pay to|ship from)\b/i;

function vendorFromAddressLabel(summary: ExpenseField[]): string | null {
  for (const f of summary) {
    const type = f.Type?.Text ?? "";
    const isVendorAddress = type === "VENDOR_ADDRESS" ||
      (type === "ADDRESS" && f.GroupProperties?.some((g) => g.Types?.includes("VENDOR")));
    const label = f.LabelDetection?.Text?.replace(/\s+/g, " ").trim();
    if (!isVendorAddress || !label) continue;
    if (label.endsWith(":") || GENERIC_ADDRESS_LABEL.test(label) || label.length > 60) continue;
    return tidyVendor(label);
  }
  return null;
}

/** Column headings that hold the name of the service or part on a line item. */
const SERVICE_COLUMN = /product|service|item|part|labou?r|task|job/i;

/**
 * One line item as plain words: "Refrigerator repair — includes inspection & repair of …".
 * Textract puts the description in ITEM, and often the service name in an OTHER column
 * headed "Product / Service".
 */
function describeLine(fields: ExpenseField[]): Found | null {
  const item = best(fields, ["ITEM"]);
  const named = fields
    .filter((f) => f.Type?.Text === "OTHER" && SERVICE_COLUMN.test(f.LabelDetection?.Text ?? ""))
    .map((f) => ({ text: f.ValueDetection?.Text?.trim() ?? "", confidence: f.ValueDetection?.Confidence ?? 0 }))
    .find((f) => f.text && !/^[\d$.,\s]+$/.test(f.text));

  if (named && item && !item.text.toLowerCase().includes(named.text.toLowerCase())) {
    const description = item.text.replace(/\s+/g, " ").trim();
    return {
      text: `${sentenceCase(named.text)} — ${description.charAt(0).toLowerCase()}${description.slice(1)}`,
      confidence: Math.min(named.confidence, item.confidence),
    };
  }
  return item ?? named ?? best(fields, ["EXPENSE_ROW"]);
}

// ---------------------------------------------------------------------------
// Item suggestion: same vendor as before → that item; otherwise keyword match.
// ---------------------------------------------------------------------------

const KEYWORDS: Record<string, string[]> = {
  furnace: ["furnace", "hvac", "heating", "heat", "igniter", "blower", "air filter", "tune-up", "tune up"],
  "water heater": ["water heater", "hot water", "tank", "anode", "flush"],
  dryer: ["dryer", "lint", "vent cleaning", "dryer vent"],
  roof: ["roof", "shingle", "gutter", "flashing"],
  car: ["oil change", "tire", "brake", "alignment", "engine", "transmission", "vehicle"],
  "air conditioner": ["air conditioner", "a/c", "ac unit", "condenser", "refrigerant"],
  plumbing: ["plumb", "drain", "pipe", "faucet", "toilet", "sewer"],
  refrigerator: ["refrigerator", "fridge", "icemaker", "ice maker", "freezer"],
  dishwasher: ["dishwasher"],
  washer: ["washer", "washing machine"],
  oven: ["oven", "stove", "cooktop"],
};

export function suggestItem(
  text: string,
  vendor: string,
  items: ItemForMatching[],
  history: VendorHistory,
): string | null {
  const v = vendor.trim().toLowerCase();
  if (v) {
    const counts = new Map<string, number>();
    for (const h of history) {
      if (h.vendor.trim().toLowerCase() === v) counts.set(h.item_id, (counts.get(h.item_id) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top && items.some((i) => i.id === top[0])) return top[0];
  }

  const hay = text.toLowerCase();
  let bestItem: string | null = null;
  let bestScore = 0;
  for (const item of items) {
    const name = item.name.toLowerCase();
    let score = hay.includes(name) ? 3 : 0;
    for (const [key, words] of Object.entries(KEYWORDS)) {
      if (name.includes(key) || key.includes(name)) {
        score += words.filter((w) => hay.includes(w)).length;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestItem = item.id;
    }
  }
  return bestItem;
}

// ---------------------------------------------------------------------------
// Parsing helpers
// ---------------------------------------------------------------------------

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Reads common US invoice date formats. Returns YYYY-MM-DD or null. */
export function parseInvoiceDate(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/,/g, " ").replace(/\./g, " ").replace(/\s+/g, " ");
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) return build(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})$/);
  if (m) return build(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1], +m[2]); // US: month first
  m = s.match(/^([a-z]{3,9}) (\d{1,2})(?:st|nd|rd|th)? (\d{4})$/);
  if (m) return monthName(m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})(?:st|nd|rd|th)? ([a-z]{3,9}) (\d{4})$/);
  if (m) return monthName(m[2], +m[1], +m[3]);
  return null;
}

function monthName(name: string, day: number, year: number): string | null {
  const month = MONTHS.indexOf(name.slice(0, 3));
  return month < 0 ? null : build(year, month + 1, day);
}

function build(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "$1,234.5" → "1234.50". Returns null if there's no usable number. */
export function parseMoney(raw: string): string | null {
  const m = raw.replace(/[^\d.,-]/g, "").replace(/,/g, "").match(/-?\d+(\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  if (!Number.isFinite(n) || n < 0) return null;
  return n.toFixed(2);
}

function tidyVendor(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function sentenceCase(raw: string): string {
  const s = raw.replace(/\s+/g, " ").trim();
  if (s === s.toUpperCase()) return s.charAt(0) + s.slice(1).toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
