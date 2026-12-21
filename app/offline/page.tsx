import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline" };

/** Shown by the service worker when a page can't load. Must stay static. */
export default function OfflinePage() {
    return (
        <main className="mx-auto flex max-w-sm flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- cached static SVG */}
            <img src="/goals-bingo-icon.svg" alt="" className="size-16" />
            <h1 className="font-display text-2xl font-semibold">You&apos;re offline</h1>
            <p className="text-ink-muted">Goals Bingo needs a connection to load your games. Check your signal and try again.</p>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full reload is the point when offline */}
            <a href="/" className="mt-2 inline-flex min-h-11 items-center rounded-md bg-primary px-4 font-medium text-primary-ink">
                Try again
            </a>
        </main>
    );
}
