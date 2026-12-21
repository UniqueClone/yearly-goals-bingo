import type { ReactNode } from "react";

export function EmptyState({
    icon,
    title,
    children,
    action,
}: {
    icon?: ReactNode;
    title: ReactNode;
    children?: ReactNode;
    action?: ReactNode;
}) {
    return (
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            {icon && <div className="text-4xl" aria-hidden>{icon}</div>}
            <h2 className="font-display text-xl font-semibold">{title}</h2>
            {children && <div className="max-w-xs text-ink-muted">{children}</div>}
            {action}
        </div>
    );
}
