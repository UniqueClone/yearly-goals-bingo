"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./env";

let client: ReturnType<typeof createBrowserClient<Database, "bingo">> | undefined;

/** Supabase client for Client Components (one instance per tab). */
export function createClient() {
    client ??= createBrowserClient<Database, "bingo">(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        db: { schema: "bingo" },
    });
    return client;
}
