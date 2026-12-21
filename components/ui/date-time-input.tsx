"use client";

import { useSyncExternalStore, type ComponentProps } from "react";
import { Input } from "./field";

/** Value for <input type="datetime-local"> in the browser's time zone. */
function toLocalInput(iso: string): string {
    const d = new Date(iso);
    const pad = (n: number, width = 2) => String(n).padStart(width, "0");
    return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const noSubscribe = () => () => {};

/**
 * Date and time field that takes and returns ISO strings. It stays empty in
 * the server HTML, because the server doesn't know the viewer's time zone.
 */
export function DateTimeInput({
    value,
    onChange,
    ...props
}: Omit<ComponentProps<typeof Input>, "type" | "value" | "onChange"> & {
    value: string | null;
    onChange: (iso: string | null) => void;
}) {
    const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
    return (
        <Input
            {...props}
            type="datetime-local"
            value={inBrowser && value ? toLocalInput(value) : ""}
            onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)}
        />
    );
}
