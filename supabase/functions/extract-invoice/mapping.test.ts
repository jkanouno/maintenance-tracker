// Run with: deno test supabase/functions/extract-invoice/
import { assertEquals } from "jsr:@std/assert@1";

import { mapExpense, parseInvoiceDate, parseMoney, suggestItem, type ExpenseDocument } from "./mapping.ts";

const items = [
  { id: "furnace", name: "Furnace" },
  { id: "fridge", name: "Refrigerator" },
  { id: "water-heater", name: "Water heater" },
  { id: "dryer", name: "Dryer" },
  { id: "car", name: "Family car" },
];

const field = (type: string, text: string, confidence = 99) => ({
  Type: { Text: type, Confidence: 99 },
  ValueDetection: { Text: text, Confidence: confidence },
});

Deno.test("reads a clean printed invoice", () => {
  const doc: ExpenseDocument = {
    SummaryFields: [
      field("VENDOR_NAME", "Brightside Heating & Cooling"),
      field("INVOICE_RECEIPT_DATE", "10/06/2026"),
      field("SUBTOTAL", "$175.00"),
      field("TOTAL", "$189.00"),
    ],
    LineItemGroups: [{
      LineItems: [
        { LineItemExpenseFields: [field("ITEM", "ANNUAL FURNACE TUNE-UP"), field("PRICE", "150.00")] },
        { LineItemExpenseFields: [field("ITEM", "Air filter replacement"), field("PRICE", "25.00")] },
      ],
    }],
  };
  assertEquals(mapExpense(doc, items, []), {
    vendor: "Brightside Heating & Cooling",
    date: "2026-10-06",
    cost: "189.00",
    work: "Annual furnace tune-up; Air filter replacement",
    suggestedItemId: "furnace",
    unsure: [],
  });
});

Deno.test("flags low-confidence and missing fields", () => {
  const doc: ExpenseDocument = {
    SummaryFields: [field("VENDOR_NAME", "Clearwater Plumbing"), field("TOTAL", "120", 60)],
    LineItemGroups: [{ LineItems: [{ LineItemExpenseFields: [field("ITEM", "flushed tank", 70)] }] }],
  };
  const result = mapExpense(doc, items, []);
  assertEquals(result.date, "");
  assertEquals(result.cost, "120.00");
  assertEquals(result.unsure, ["date", "cost", "work"]);
  assertEquals(result.suggestedItemId, "water-heater");
});

Deno.test("an empty result flags everything and suggests nothing", () => {
  assertEquals(mapExpense(undefined, items, []), {
    vendor: "", date: "", cost: "", work: "", suggestedItemId: null, unsure: ["vendor", "date", "cost", "work"],
  });
});

Deno.test("the item the user started from wins over guessing", () => {
  const doc: ExpenseDocument = { SummaryFields: [field("VENDOR_NAME", "Main Street Auto")] };
  assertEquals(mapExpense(doc, items, [], "dryer").suggestedItemId, "dryer");
});

Deno.test("a vendor used before suggests the same item", () => {
  const history = [{ vendor: "ClearFlow Vent Co.", item_id: "dryer" }];
  assertEquals(suggestItem("service call", "clearflow vent co.", items, history), "dryer");
});

Deno.test("keywords suggest an item when the vendor is new", () => {
  assertEquals(suggestItem("OIL CHANGE AND TIRE ROTATION", "Quick Lube", items, []), "car");
  assertEquals(suggestItem("misc labor", "Handy Co", items, []), null);
});

Deno.test("parses common invoice date formats", () => {
  assertEquals(parseInvoiceDate("10/06/2026"), "2026-10-06");
  assertEquals(parseInvoiceDate("10/6/26"), "2026-10-06");
  assertEquals(parseInvoiceDate("2026-10-06"), "2026-10-06");
  assertEquals(parseInvoiceDate("Oct. 6, 2026"), "2026-10-06");
  assertEquals(parseInvoiceDate("October 6th 2026"), "2026-10-06");
  assertEquals(parseInvoiceDate("6 Oct 2026"), "2026-10-06");
  assertEquals(parseInvoiceDate("13/40/2026"), null);
  assertEquals(parseInvoiceDate("soon"), null);
});

Deno.test("parses money", () => {
  assertEquals(parseMoney("$1,234.5"), "1234.50");
  assertEquals(parseMoney("USD 189"), "189.00");
  assertEquals(parseMoney("n/a"), null);
});

// Real Textract output (trimmed) from a Jobber-style invoice tested on Nov 11, 2026.
// The business name only appears as the label of the vendor address, and the service
// name sits in a "PRODUCT / SERVICE" column separate from the description.
Deno.test("real invoice: vendor from the address label, service name + description", () => {
  const doc: ExpenseDocument = {
    SummaryFields: [
      { Type: { Text: "NAME" }, GroupProperties: [{ Types: ["RECEIVER"] }], ValueDetection: { Text: "Bob Jones", Confidence: 97 } },
      {
        Type: { Text: "ADDRESS" }, GroupProperties: [{ Types: ["VENDOR"] }],
        LabelDetection: { Text: "Service Provider" },
        ValueDetection: { Text: "3150 McGavock Pk, Nashville, Tennessee, 37214, US", Confidence: 92 },
      },
      { Type: { Text: "INVOICE_RECEIPT_DATE" }, LabelDetection: { Text: "Issued" }, ValueDetection: { Text: "2024-02-19", Confidence: 100 } },
      { Type: { Text: "SUBTOTAL" }, ValueDetection: { Text: "$350.00", Confidence: 100 } },
      { Type: { Text: "TOTAL" }, LabelDetection: { Text: "Total" }, ValueDetection: { Text: "$395.50", Confidence: 100 } },
    ],
    LineItemGroups: [{
      LineItems: [{
        LineItemExpenseFields: [
          { Type: { Text: "OTHER" }, LabelDetection: { Text: "PRODUCT / SERVICE" }, ValueDetection: { Text: "Refrigerator repair", Confidence: 84 } },
          { Type: { Text: "ITEM" }, LabelDetection: { Text: "DESCRIPTION" }, ValueDetection: { Text: "Includes inspection & repair of\nmalfunctioning icemaker.", Confidence: 100 } },
          { Type: { Text: "PRICE" }, ValueDetection: { Text: "$350.00", Confidence: 100 } },
        ],
      }],
    }],
  };
  assertEquals(mapExpense(doc, items, []), {
    vendor: "Service Provider",
    date: "2024-02-19",
    cost: "395.50",
    work: "Refrigerator repair — includes inspection & repair of malfunctioning icemaker.",
    suggestedItemId: "fridge",
    unsure: ["vendor", "work"],
  });
});

Deno.test("generic address labels are not mistaken for a business name", () => {
  const doc: ExpenseDocument = {
    SummaryFields: [{
      Type: { Text: "VENDOR_ADDRESS" }, LabelDetection: { Text: "Remit to:" },
      ValueDetection: { Text: "PO Box 12, Ann Arbor, MI", Confidence: 95 },
    }],
  };
  assertEquals(mapExpense(doc, items, []).vendor, "");
});
