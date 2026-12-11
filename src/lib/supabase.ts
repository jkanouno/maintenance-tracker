// Supabase client for the app, set up the way the Supabase Expo quickstart describes:
// sessions are kept in Expo's SQLite-backed localStorage so users stay signed in.
//
// Configure with .env.local (see .env.example):
//   EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
//   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
// Only the publishable key belongs in the app. Never put a secret key here.

import 'react-native-url-polyfill/auto';
import './local-storage'; // SQLite-backed localStorage on phones (see local-storage.native.ts)

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** False until the team adds Supabase keys; the app then uses its built-in demo data. */
export const isBackendConfigured = Boolean(url && publishableKey);

// TODO: after the first `supabase db push`, generate types and use createClient<Database>:
//   npx supabase gen types typescript --project-id <ref> --schema public > src/data/database.types.ts
export const supabase: SupabaseClient | null = isBackendConfigured
  ? createClient(url!, publishableKey!, {
      auth: {
        // Guard so nothing breaks if this module is ever evaluated without a browser/native storage.
        storage: typeof localStorage === 'undefined' ? undefined : localStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local');
  }
  return supabase;
}
