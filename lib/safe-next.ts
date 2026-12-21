/** Only allow same-site relative redirects, to avoid open redirects. */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
    if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
        return fallback;
    }
    return next;
}
