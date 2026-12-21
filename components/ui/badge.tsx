import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "primary" | "accent" | "warning" | "danger";

const tones: Record<Tone, string> = {
    neutral: "bg-surface-2 text-ink",
    primary: "bg-primary text-primary-ink",
    accent: "bg-accent text-accent-ink",
    warning: "bg-cell-pending text-cell-pending-ink",
    danger: "bg-danger text-danger-ink",
};

export function Badge({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: Tone }) {
    return (
        <span
            className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
                tones[tone],
                className,
            )}
            {...props}
        />
    );
}
