import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "lg";

const base =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 font-medium " +
    "transition-colors duration-(--dur-fast) disabled:cursor-not-allowed disabled:opacity-50 " +
    "select-none active:scale-[0.98]";

const variants: Record<Variant, string> = {
    primary: "bg-primary text-primary-ink hover:bg-primary-hover",
    secondary: "border border-border bg-surface text-ink hover:bg-surface-2",
    ghost: "text-ink hover:bg-surface-2",
    danger: "bg-danger text-danger-ink hover:opacity-90",
};

const sizes: Record<Size, string> = {
    md: "text-base",
    lg: "min-h-12 px-5 text-lg",
};

export interface ButtonStyleProps {
    variant?: Variant;
    size?: Size;
    block?: boolean;
}

/** Button classes, for links that should look like buttons. */
export function buttonClasses({ variant = "primary", size = "md", block }: ButtonStyleProps = {}) {
    return cn(base, variants[variant], sizes[size], block && "w-full");
}

export interface ButtonProps extends ComponentProps<"button">, ButtonStyleProps {
    loading?: boolean;
}

export function Button({
    variant,
    size,
    block,
    loading,
    disabled,
    className,
    children,
    type = "button",
    ...props
}: ButtonProps) {
    return (
        <button
            type={type}
            className={cn(buttonClasses({ variant, size, block }), className)}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            {...props}
        >
            {loading && (
                <span
                    aria-hidden
                    className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
                />
            )}
            {children}
        </button>
    );
}
