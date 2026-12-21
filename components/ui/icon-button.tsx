import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export interface IconButtonProps extends Omit<ComponentProps<"button">, "aria-label"> {
    /** Required: icon buttons have no visible text. */
    label: string;
}

export function IconButton({ label, className, type = "button", ...props }: IconButtonProps) {
    return (
        <button
            type={type}
            aria-label={label}
            title={label}
            className={cn(
                "inline-flex size-11 items-center justify-center rounded-full text-ink",
                "hover:bg-surface-2 disabled:opacity-50",
                className,
            )}
            {...props}
        />
    );
}
