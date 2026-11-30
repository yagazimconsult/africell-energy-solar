"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// The inventory app uses its OWN Supabase project (separate from the public website's), so staff,
// sales and receipt data never share a database with website visitors.
const url = process.env.NEXT_PUBLIC_INVENTORY_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_INVENTORY_SUPABASE_PUBLISHABLE_KEY;

export const inventoryConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;

export function inv(): SupabaseClient {
  if (!client) {
    client = createClient(url ?? "http://localhost", key ?? "missing", {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "africell-aba-inventory-auth" },
    });
  }
  return client;
}

/** Unwraps a Supabase response, throwing a readable error instead of returning {error}. */
export function ok<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}
