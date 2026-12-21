import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

const control =
    "w-full rounded-md border border-border bg-surface px-3 text-base text-ink " +
    "placeholder:text-ink-muted aria-invalid:border-danger";

interface FieldProps {
    label: ReactNode;
    /** Visually hide the label but keep it for screen readers. */
    hideLabel?: boolean;
    hint?: ReactNode;
    error?: ReactNode;
}

function FieldShell({
    id,
    label,
    hideLabel,
    hint,
    error,
    children,
}: FieldProps & { id: string; children: ReactNode }) {
    return (
        <div className="flex flex-col gap-1">
            <label htmlFor={id} className={cn("text-sm font-medium", hideLabel && "sr-only")}>
                {label}
            </label>
            {children}
            {error ? (
                <p id={`${id}-msg`} className="text-sm text-danger">
                    {error}
                </p>
            ) : hint ? (
                <p id={`${id}-msg`} className="text-sm text-ink-muted">
                    {hint}
                </p>
            ) : null}
        </div>
    );
}

export function Input({
    label,
    hideLabel,
    hint,
    error,
    id,
    className,
    ...props
}: FieldProps & ComponentProps<"input">) {
    const autoId = useId();
    const fieldId = id ?? autoId;
    return (
        <FieldShell id={fieldId} label={label} hideLabel={hideLabel} hint={hint} error={error}>
            <input
                id={fieldId}
                aria-invalid={error ? true : undefined}
                aria-describedby={error || hint ? `${fieldId}-msg` : undefined}
                className={cn(control, "min-h-11", className)}
                {...props}
            />
        </FieldShell>
    );
}

export function Textarea({
    label,
    hideLabel,
    hint,
    error,
    id,
    className,
    rows = 3,
    ...props
}: FieldProps & ComponentProps<"textarea">) {
    const autoId = useId();
    const fieldId = id ?? autoId;
    return (
        <FieldShell id={fieldId} label={label} hideLabel={hideLabel} hint={hint} error={error}>
            <textarea
                id={fieldId}
                rows={rows}
                aria-invalid={error ? true : undefined}
                aria-describedby={error || hint ? `${fieldId}-msg` : undefined}
                className={cn(control, "py-2", className)}
                {...props}
            />
        </FieldShell>
    );
}
