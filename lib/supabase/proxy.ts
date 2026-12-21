import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./env";

/** Paths that work signed out. Everything else redirects to sign-in. */
const PUBLIC_PREFIXES = ["/sign-in", "/auth/", "/join/", "/offline"];

/**
 * Refreshes the Supabase session cookie on every request and redirects
 * signed-out visitors to sign-in. This is an optimistic check only: pages
 * and RPCs still verify the user themselves.
 */
export async function updateSession(request: NextRequest) {
    let response = NextResponse.next({ request });

    const supabase = createServerClient<Database, "bingo">(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        db: { schema: "bingo" },
        cookies: {
            getAll: () => request.cookies.getAll(),
            setAll: (toSet) => {
                for (const { name, value } of toSet) request.cookies.set(name, value);
                response = NextResponse.next({ request });
                for (const { name, value, options } of toSet) {
                    response.cookies.set(name, value, options);
                }
            },
        },
    });

    // Must run before any other logic so the session is refreshed.
    const { data } = await supabase.auth.getClaims();
    const signedIn = Boolean(data?.claims?.sub);

    const { pathname, search } = request.nextUrl;
    const isPublic = PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
    if (!signedIn && !isPublic) {
        const url = request.nextUrl.clone();
        url.pathname = "/sign-in";
        url.search = "";
        if (pathname !== "/") url.searchParams.set("next", pathname + search);
        const redirect = NextResponse.redirect(url);
        for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
        return redirect;
    }

    return response;
}
