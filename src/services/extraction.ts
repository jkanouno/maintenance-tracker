import { isBackendConfigured } from '@/lib/supabase';
import { todayISO } from '@/lib/dates';
import type { ExtractedInvoice } from '@/data/types';

import { scanInvoice } from './api';

export type ExtractionOutcome = {
  result: ExtractedInvoice;
  /** Backend only: where the photo was uploaded and its invoice_scans row. */
  photoPath?: string;
  scanId?: string;
};

/**
 * Reads vendor, date, total and work done from an invoice photo.
 *
 * - With Supabase configured (.env.local): uploads the photo and calls the
 *   extract-invoice Edge Function, which uses Amazon Textract.
 * - Without it (demo mode): returns example values after a short delay.
 */
export async function extractInvoice(photoUri: string, itemIdHint?: string): Promise<ExtractionOutcome> {
  if (isBackendConfigured) {
    const { result, scanId, photoPath } = await scanInvoice(photoUri, itemIdHint);
    return { result, scanId, photoPath };
  }

  await new Promise((resolve) => setTimeout(resolve, 1200));
  return {
    result: {
      vendor: 'Brightside Heating & Cooling',
      date: todayISO(),
      cost: '189.00',
      work: 'Annual tune-up, replaced air filter',
      suggestedItemId: itemIdHint ?? 'furnace',
      unsure: ['work'],
    },
  };
}
