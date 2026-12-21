import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/app-header";
import { AvatarStack, buttonClasses, Card, EmptyState } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { JoinButton } from "./join-button";

export const metadata: Metadata = { title: "Join a game" };

export default async function JoinPage({ params, searchParams }: PageProps<"/join/[code]">) {
    const { code } = await params;
    const { auto } = await searchParams;
    const supabase = await createClient();
    const [{ data: claims }, { data: preview }] = await Promise.all([
        supabase.auth.getClaims(),
        supabase.rpc("preview_game", { p_code: code }).maybeSingle(),
    ]);
    const signedIn = Boolean(claims?.claims?.sub);

    if (!preview) {
        return (
            <Page>
                <EmptyState
                    icon="🔗"
                    title="Invite not found"
                    action={<Link href="/" className={buttonClasses()}>Go to your games</Link>}
                >
                    This invite link isn&apos;t valid. The host may have made a new one, so ask them to share it again.
                </EmptyState>
            </Page>
        );
    }

    const players = (preview.players as Array<{ display_name: string }>).map((p) => ({ name: p.display_name }));
    const joinPath = `/join/${code}`;

    return (
        <Page>
            <div className="flex flex-1 flex-col justify-center gap-6 py-6">
                <div className="flex flex-col items-center gap-2 text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element -- static SVG */}
                    <img src="/goals-bingo-icon.svg" alt="" className="size-14" />
                    <p className="text-ink-muted">{preview.host_name} invited you to</p>
                    <h1 className="font-display text-3xl font-bold">{preview.name}</h1>
                    <p className="text-ink-muted">Goals Bingo · {preview.season_year} season</p>
                </div>
                <Card className="flex flex-col items-center gap-2">
                    <AvatarStack people={players} max={8} size="md" />
                    <p className="text-sm text-ink-muted">
                        {preview.player_count} {preview.player_count === 1 ? "player" : "players"} so far
                    </p>
                </Card>

                {preview.is_member ? (
                    <Link href={`/g/${preview.game_id}`} className={buttonClasses({ size: "lg", block: true })}>
                        You&apos;re in. Open the game
                    </Link>
                ) : !preview.joinable ? (
                    <p className="rounded-md bg-surface-2 p-4 text-center">
                        This game has started, so it&apos;s too late to join. Ask {preview.host_name} about the next one!
                    </p>
                ) : signedIn ? (
                    <JoinButton code={code} auto={auto === "1"} />
                ) : (
                    <div className="flex flex-col gap-2">
                        <Link
                            href={`/sign-in?next=${encodeURIComponent(`${joinPath}?auto=1`)}`}
                            className={buttonClasses({ size: "lg", block: true })}
                        >
                            Sign in to join
                        </Link>
                        <p className="text-center text-sm text-ink-muted">We&apos;ll email you a code. No password needed.</p>
                    </div>
                )}
            </div>
        </Page>
    );
}
