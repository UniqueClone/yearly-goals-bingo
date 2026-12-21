import Link from "next/link";
import type { ReactNode } from "react";

/** Sticky top bar: optional back link, title, optional actions on the right. */
export function AppHeader({
    title,
    back,
    actions,
}: {
    title: ReactNode;
    back?: { href: string; label: string };
    actions?: ReactNode;
}) {
    return (
        <header className="sticky top-0 z-30 border-b border-border bg-bg/90 pt-[env(safe-area-inset-top)] backdrop-blur">
            <div className="mx-auto flex h-14 max-w-lg items-center gap-1 px-2">
                {back ? (
                    <Link
                        href={back.href}
                        aria-label={back.label}
                        className="inline-flex size-11 items-center justify-center rounded-full text-xl hover:bg-surface-2"
                    >
                        <span aria-hidden>←</span>
                    </Link>
                ) : (
                    <span className="w-3" />
                )}
                <h1 className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{title}</h1>
                {actions}
            </div>
        </header>
    );
}

export function Page({ children }: { children: ReactNode }) {
    return (
        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
            {children}
        </main>
    );
}
