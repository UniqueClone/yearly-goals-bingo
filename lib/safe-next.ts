/** Only allow same-site relative redirects, to avoid open redirects. */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
    if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
        return fallback;
    }
    return next;
}

/**
 * Where to go once signed in: the name prompt for users who haven't chosen a
 * display name yet, otherwise `next`.
 */
export function afterSignIn(profile: { name_set_at: string | null } | null, next: string): string {
    if (profile && !profile.name_set_at) return `/welcome?next=${encodeURIComponent(next)}`;
    return next;
}
