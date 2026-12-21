import type { Metadata } from "next";
import { safeNext } from "@/lib/safe-next";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
    const params = await searchParams;
    const next = safeNext(typeof params.next === "string" ? params.next : null);
    const expired = params.error === "link_expired";
    return (
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-10">
            <div className="flex flex-col items-center gap-3 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- static SVG */}
                <img src="/goals-bingo-icon.svg" alt="" className="size-16" />
                <h1 className="font-display text-3xl font-bold">Goals Bingo</h1>
                <p className="text-ink-muted">Write your goals, race your friends to a bingo.</p>
            </div>
            <SignInForm next={next} expired={expired} />
        </main>
    );
}
