import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./env";

/** Supabase client for Server Components, Server Actions and Route Handlers. */
export async function createClient() {
    const cookieStore = await cookies();
    return createServerClient<Database, "bingo">(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        db: { schema: "bingo" },
        cookies: {
            getAll: () => cookieStore.getAll(),
            setAll: (toSet) => {
                try {
                    for (const { name, value, options } of toSet) {
                        cookieStore.set(name, value, options);
                    }
                } catch {
                    // Called from a Server Component, where cookies are read-only.
                    // The proxy refreshes the session, so this is safe to ignore.
                }
            },
        },
    });
}

export type ServerClient = Awaited<ReturnType<typeof createClient>>;
