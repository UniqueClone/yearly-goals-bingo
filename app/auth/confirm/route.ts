import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { afterSignIn, safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

/**
 * Landing page for the email link. Uses the token hash (not PKCE), so it
 * works even when the link opens in a different browser from the one that
 * asked for it.
 */
export async function GET(request: NextRequest) {
    const { searchParams, origin } = request.nextUrl;
    const tokenHash = searchParams.get("token_hash");
    const type = (searchParams.get("type") ?? "email") as EmailOtpType;
    const next = safeNext(searchParams.get("next"));

    if (tokenHash) {
        const supabase = await createClient();
        const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
        if (!error) {
            const { data: profile } = await supabase.rpc("me");
            return NextResponse.redirect(new URL(afterSignIn(profile, next), origin));
        }
    }

    const failed = new URL("/sign-in", origin);
    failed.searchParams.set("error", "link_expired");
    if (next !== "/") failed.searchParams.set("next", next);
    return NextResponse.redirect(failed);
}
