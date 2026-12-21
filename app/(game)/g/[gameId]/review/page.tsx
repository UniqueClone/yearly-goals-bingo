import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppHeader, Page } from "@/components/app-header";
import { LiveRefresh } from "@/components/game/live-refresh";
import { Avatar, Badge } from "@/components/ui";
import { getGame, requireProfile } from "@/lib/data";
import { flagsToReplace } from "@/lib/game";
import { createClient } from "@/lib/supabase/server";
import { FlagButton } from "./flag-button";
import { FlagList } from "./flag-list";
import { ReplaceCard } from "./replace-card";

export const metadata: Metadata = { title: "Review goals" };

export default async function ReviewPage({ params }: PageProps<"/g/[gameId]/review">) {
    const { gameId } = await params;
    const profile = await requireProfile(`/g/${gameId}/review`);
    const game = await getGame(gameId);
    if (!game) notFound();
    if (game.phase !== "review") redirect(`/g/${gameId}`);

    // RLS leaves out the viewer's own friend goal while it is secret.
    const supabase = await createClient();
    const { data, error } = await supabase
        .from("goals")
        .select("id, owner_id, kind, title, details, status, is_placeholder, flags:goal_flags(flagger_id, note)")
        .eq("game_id", gameId)
        .neq("status", "replaced")
        .order("position")
        .order("created_at", { referencedTable: "goal_flags" });
    if (error) throw new Error(error.message);

    const goals = data.map((g) => ({ ...g, toReplace: g.is_placeholder || g.status === "needs_replacement" }));
    type ReviewGoal = (typeof goals)[number];
    const needed = flagsToReplace(game.challenge_threshold, game.players.length);
    const nameOf = new Map(game.players.map((p) => [p.user_id, p.profile?.display_name ?? "Player"]));
    // The viewer's own list comes last: reviewing friends is the job here.
    const players = [...game.players].sort((a, b) => Number(a.user_id === profile.id) - Number(b.user_id === profile.id));

    const mine = goals.filter((g) => g.owner_id === profile.id && g.kind === "own" && g.toReplace);
    const missing = goals.filter((g) => g.owner_id !== profile.id && g.kind === "friend" && g.is_placeholder);
    const flagsOn = (g: ReviewGoal) => g.flags.map((f) => ({ name: nameOf.get(f.flagger_id) ?? "Player", note: f.note }));

    return (
        <>
            <LiveRefresh gameId={gameId} />
            <AppHeader title="Review goals" back={{ href: `/g/${gameId}`, label: "Back to the game" }} />
            <Page>
                <p className="text-ink-muted">
                    Flag goals that look too easy. {needed} {needed === 1 ? "flag means" : "flags mean"} a goal has to be replaced.
                </p>

                {mine.length > 0 && (
                    <section aria-labelledby="replace-heading" className="flex flex-col gap-3">
                        <h2 id="replace-heading" className="font-display text-lg font-semibold">
                            Your goals to replace ({mine.length})
                        </h2>
                        {mine.map((g) => (
                            <ReplaceCard key={g.id} goalId={g.id} heading={g.title} flagged={!g.is_placeholder} flags={flagsOn(g)} />
                        ))}
                    </section>
                )}

                {missing.length > 0 && (
                    <section aria-labelledby="missing-heading" className="flex flex-col gap-3">
                        <div>
                            <h2 id="missing-heading" className="font-display text-lg font-semibold">
                                Friend goals to write
                            </h2>
                            <p className="text-sm text-ink-muted">Nobody suggested a goal for these players. The first one written is used.</p>
                        </div>
                        {missing.map((g) => (
                            <ReplaceCard key={g.id} goalId={g.id} heading={`A goal for ${nameOf.get(g.owner_id)}`} />
                        ))}
                    </section>
                )}

                <section aria-labelledby="all-heading" className="flex flex-col gap-3">
                    <h2 id="all-heading" className="font-display text-lg font-semibold">
                        Everyone&apos;s goals
                    </h2>
                    {players.map((p) => {
                        const own = p.user_id === profile.id;
                        const name = nameOf.get(p.user_id) ?? "Player";
                        const list = goals.filter((g) => g.owner_id === p.user_id);
                        const replacing = list.filter((g) => g.toReplace).length;
                        return (
                            <details key={p.user_id} className="rounded-lg border border-border bg-surface">
                                <summary className="flex min-h-14 cursor-pointer items-center gap-3 px-3">
                                    <Avatar name={name} size="sm" />
                                    <span className="min-w-0 flex-1 truncate font-medium">
                                        {name}
                                        {own && <span className="text-ink-muted"> (you)</span>}
                                    </span>
                                    <span className="text-sm text-ink-muted">{replacing > 0 ? `${replacing} to replace` : `${list.length} goals`}</span>
                                </summary>
                                <ul className="flex flex-col divide-y divide-border border-t border-border">
                                    {list.map((g) => (
                                        <li key={g.id} className="flex items-start gap-3 px-3 py-2">
                                            <div className="flex min-w-0 flex-1 flex-col gap-1 py-2">
                                                <span className={g.is_placeholder ? "break-words text-ink-muted" : "break-words"}>{g.title}</span>
                                                {g.details && (
                                                    <span className="text-sm break-words whitespace-pre-line text-ink-muted">{g.details}</span>
                                                )}
                                                <FlagList flags={flagsOn(g)} />
                                                {(g.kind === "friend" || g.toReplace || g.flags.length > 0) && (
                                                    <span className="flex flex-wrap gap-1">
                                                        {g.kind === "friend" && <Badge>Friend goal</Badge>}
                                                        {g.flags.length > 0 && (
                                                            <Badge>
                                                                {g.flags.length} of {needed} {needed === 1 ? "flag" : "flags"}
                                                            </Badge>
                                                        )}
                                                        {g.toReplace && <Badge tone="warning">Needs replacing</Badge>}
                                                    </span>
                                                )}
                                            </div>
                                            {!own && g.kind === "own" && !g.is_placeholder && (
                                                <FlagButton
                                                    goalId={g.id}
                                                    title={g.title}
                                                    flagged={g.flags.some((f) => f.flagger_id === profile.id)}
                                                />
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </details>
                        );
                    })}
                </section>
            </Page>
        </>
    );
}
