// extract-invoice: reads vendor, date, total and work done from an uploaded invoice photo.
//
// The app (signed in) does:
//   1. upload the photo to storage bucket "invoices" at "<user id>/<scan id>.jpg"
//   2. insert an invoice_scans row with that photo_path
//   3. supabase.functions.invoke('extract-invoice', { body: { scanId, itemIdHint } })
//
// This function runs as the calling user (auth: 'user'), so row-level security still
// applies: it can only read that user's scan, photo and items.

import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

import { mapExpense } from "./mapping.ts";
import { analyzeExpense } from "./textract.ts";

type Body = { scanId?: string; itemIdHint?: string | null };

// Textract's synchronous API accepts images up to 10 MB.
const MAX_BYTES = 10 * 1024 * 1024;

// Each scan costs money (about 1 cent), and anyone with the app can make an anonymous
// account, so cap scans per account per day. Change with: supabase secrets set DAILY_SCAN_LIMIT=50
const DAILY_SCAN_LIMIT = Number(Deno.env.get("DAILY_SCAN_LIMIT") ?? "30");

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") return Response.json({ error: "Use POST" }, { status: 405 });

    const { scanId, itemIdHint = null } = (await req.json().catch(() => ({}))) as Body;
    if (!scanId) return Response.json({ error: "scanId is required" }, { status: 400 });

    const db = ctx.supabase;
    const { data: scan, error: scanError } = await db
      .from("invoice_scans")
      .select("id, photo_path")
      .eq("id", scanId)
      .maybeSingle();
    if (scanError) return Response.json({ error: scanError.message }, { status: 500 });
    if (!scan) return Response.json({ error: "Scan not found" }, { status: 404 });

    // `detail` is the technical reason (e.g. AWS's error). It's saved on the scan row and
    // returned so the app's "Details for the team" line can show it.
    const fail = async (message: string, status: number, detail?: string) => {
      const error = detail ? `${message}: ${detail}` : message;
      await db.from("invoice_scans").update({ status: "failed", error }).eq("id", scan.id);
      return Response.json({ error, detail: detail ?? null }, { status });
    };

    // The scan row for this request already exists, so "more than the limit" means over it.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count } = await db
      .from("invoice_scans")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since);
    if ((count ?? 0) > DAILY_SCAN_LIMIT) {
      return fail(`Daily scan limit reached (${DAILY_SCAN_LIMIT} per day)`, 429);
    }

    const { data: file, error: downloadError } = await db.storage.from("invoices").download(scan.photo_path);
    if (downloadError || !file) return fail("Could not open the photo", 404);
    if (file.size > MAX_BYTES) return fail("Photo is too large to read (10 MB max)", 413);

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const [expense, itemsRes, historyRes] = await Promise.all([
        analyzeExpense(bytes),
        db.from("items").select("id, name"),
        db.from("service_records").select("vendor, item_id").neq("vendor", "").limit(500),
      ]);

      const result = mapExpense(expense, itemsRes.data ?? [], historyRes.data ?? [], itemIdHint);

      await db.from("invoice_scans").update({
        status: "ready",
        result,
        raw: { summary: expense?.SummaryFields ?? [], lineItemGroups: expense?.LineItemGroups ?? [] },
      }).eq("id", scan.id);

      return Response.json(result);
    } catch (err) {
      console.error("extract-invoice failed", err);
      const detail = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      return fail("Could not read this invoice", 502, detail);
    }
  }),
};
