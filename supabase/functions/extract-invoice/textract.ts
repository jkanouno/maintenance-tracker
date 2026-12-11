// Calls Amazon Textract AnalyzeExpense on one image.
// Credentials come from function secrets (never from the app):
//   npx supabase secrets set AWS_REGION=us-east-2 AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=...
// The AWS user only needs the "textract:AnalyzeExpense" permission.

import { AnalyzeExpenseCommand, TextractClient } from "@aws-sdk/client-textract";

import type { ExpenseDocument } from "./mapping.ts";

// Reused between requests, but rebuilt if the secrets change (e.g. after rotating keys),
// so a warm function never keeps using old credentials.
let client: TextractClient | null = null;
let clientKey = "";

function textract(): TextractClient {
  const region = Deno.env.get("AWS_REGION");
  const accessKeyId = Deno.env.get("AWS_ACCESS_KEY_ID");
  const secretAccessKey = Deno.env.get("AWS_SECRET_ACCESS_KEY");
  if (!region || !accessKeyId || !secretAccessKey) {
    throw new Error("AWS credentials are not configured for this function");
  }
  const key = `${region}|${accessKeyId}|${secretAccessKey.length}|${secretAccessKey.slice(-4)}`;
  if (!client || key !== clientKey) {
    client = new TextractClient({ region, credentials: { accessKeyId, secretAccessKey } });
    clientKey = key;
  }
  return client;
}

export async function analyzeExpense(bytes: Uint8Array): Promise<ExpenseDocument | undefined> {
  const out = await textract().send(new AnalyzeExpenseCommand({ Document: { Bytes: bytes } }));
  // One photo = one invoice. If Textract splits it, the first document holds the summary.
  return out.ExpenseDocuments?.[0] as ExpenseDocument | undefined;
}
