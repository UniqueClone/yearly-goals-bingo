import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadProfile } from "@/lib/data";
import { safeNext } from "@/lib/safe-next";
import { WelcomeForm } from "./welcome-form";

export const metadata: Metadata = { title: "Welcome" };

/** Asks a newly signed-up user what to call them. */
export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
    const params = await searchParams;
    const next = safeNext(typeof params.next === "string" ? params.next : null);
    const profile = await loadProfile(`/welcome?next=${encodeURIComponent(next)}`);
    if (profile.name_set_at) redirect(next);

    return (
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-10">
            <div className="flex flex-col items-center gap-3 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- static SVG */}
                <img src="/goals-bingo-icon.svg" alt="" className="size-16" />
                <h1 className="font-display text-3xl font-bold">Welcome!</h1>
                <p className="text-ink-muted">What should your friends call you?</p>
            </div>
            <WelcomeForm next={next} />
        </main>
    );
}
