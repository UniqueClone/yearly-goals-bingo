const dateFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
});

export function formatDate(iso: string): string {
    return dateFormat.format(new Date(iso));
}

export function formatDateTime(iso: string): string {
    return dateTimeFormat.format(new Date(iso));
}

/** "in 3 days", "in 5 hours", "overdue". */
export function relativeDeadline(iso: string, now = Date.now()): string {
    const ms = new Date(iso).getTime() - now;
    if (ms <= 0) return "deadline passed";
    const hours = Math.round(ms / 3_600_000);
    if (hours < 1) return "due within the hour";
    if (hours < 48) return `due in ${hours} hour${hours === 1 ? "" : "s"}`;
    return `due in ${Math.round(hours / 24)} days`;
}
