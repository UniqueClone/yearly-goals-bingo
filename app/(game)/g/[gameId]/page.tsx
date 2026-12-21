import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader, Page } from "@/components/app-header";
import { AdvanceButton } from "@/components/game/advance-button";
import { InviteCard } from "@/components/game/invite-card";
import { LiveRefresh } from "@/components/game/live-refresh";
import { currentDeadline, nextAction } from "@/components/game/next-action";
import { Avatar, Badge, buttonClasses, Card, Stepper } from "@/components/ui";
import { getGame, requireProfile, type GameSummary } from "@/lib/data";
import { formatDateTime, relativeDeadline } from "@/lib/format";
import { ownGoalCount, PHASE_TITLES, phasesFor } from "@/lib/game";

export async function generateMetadata({ params }: PageProps<"/g/[gameId]">): Promise<Metadata> {
    const game = await getGame((await params).gameId);
    return { title: game?.name ?? "Game" };
}

function phaseIntro(game: GameSummary): string {
    const goals = ownGoalCount({
        gridSize: game.grid_size,
        freeSquare: game.free_square,
        freeSquareRandom: game.free_square_random,
        friendGoal: game.friend_goal,
        winCondition: game.win_condition,
        winTarget: game.win_target,
    });
    switch (game.phase) {
        case "lobby":
            return "Share the invite link. Once everyone's in, the host opens goal writing.";
        case "writing":
            return `Everyone writes ${goals} goals in private. Nobody sees them until review.`;
        case "friend_goals":
            return "Suggest one goal for each friend, then vote on the suggestions for everyone else.";
        case "review":
            return "Everyone's goals are visible. Flag any that look too easy.";
        case "active":
            return "Boards are revealed. Mark goals done as you go!";
        case "finished":
            return "The season is over. Here's how everyone did.";
    }
}

/** Host's advance control: label, readiness and forcing per phase. */
function advanceControl(game: GameSummary) {
    const pending = game.players.filter((p) => !p.goals_submitted_at).length;
    switch (game.phase) {
        case "lobby":
            return {
                label: "Open goal writing",
                ready: game.players.length >= 2,
                criteria:
                    game.players.length >= 2
                        ? "Rules lock once writing opens."
                        : "You need at least one friend in the game first.",
            };
        case "writing":
            return {
                label: game.friend_goal ? "Move on to friend goals" : "Move on to review",
                ready: pending === 0,
                criteria:
                    pending === 0
                        ? "Everyone has submitted."
                        : `Waiting for ${pending} ${pending === 1 ? "player" : "players"} to submit.`,
                forceWarning: `${pending} ${pending === 1 ? "player hasn't" : "players haven't"} submitted. Missing goals become placeholders they can edit later.`,
            };
        default:
            return null;
    }
}

export default async function GameHubPage({ params, searchParams }: PageProps<"/g/[gameId]">) {
    const { gameId } = await params;
    const { joined } = await searchParams;
    const profile = await requireProfile(`/g/${gameId}`);
    const game = await getGame(gameId);
    if (!game) notFound();

    const isHost = game.host_id === profile.id;
    const action = nextAction(game, profile.id);
    const deadline = currentDeadline(game);
    const control = isHost ? advanceControl(game) : null;
    const submitted = game.players.filter((p) => p.goals_submitted_at).length;

    return (
        <>
            <LiveRefresh gameId={game.id} />
            <AppHeader title={game.name} back={{ href: "/", label: "Back to your games" }} />
            <Page>
                {joined === "1" && (
                    <p role="status" className="rounded-md bg-accent px-4 py-3 text-accent-ink">
                        You&apos;re in! 🎉
                    </p>
                )}
                <Stepper steps={phasesFor(game.friend_goal)} current={game.phase} />

                <Card className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-xl font-semibold">{PHASE_TITLES[game.phase]}</h2>
                        {deadline && <Badge tone="warning">{relativeDeadline(deadline)}</Badge>}
                    </div>
                    <p className="text-ink-muted">{phaseIntro(game)}</p>
                    {deadline && <p className="text-sm text-ink-muted">Deadline: {formatDateTime(deadline)}</p>}
                    {game.phase === "writing" && (
                        <Link
                            href={action.href}
                            className={buttonClasses({ variant: action.urgent ? "primary" : "secondary", block: true, size: "lg" })}
                        >
                            {action.urgent ? "Write your goals" : "Edit your goals"}
                        </Link>
                    )}
                    {["friend_goals", "review", "active", "finished"].includes(game.phase) && (
                        <p className="rounded-md bg-surface-2 px-3 py-2 text-sm">
                            This step opens in the app soon. Hang tight!
                        </p>
                    )}
                </Card>

                {control && (
                    <Card className="flex flex-col gap-3">
                        <div>
                            <h2 className="font-display text-lg font-semibold">Host controls</h2>
                            <p className="text-sm text-ink-muted">{control.criteria}</p>
                        </div>
                        <AdvanceButton
                            gameId={game.id}
                            label={control.label}
                            ready={control.ready}
                            forceWarning={"forceWarning" in control ? control.forceWarning : undefined}
                        />
                    </Card>
                )}

                {(game.phase === "lobby" || game.phase === "writing") && (
                    <InviteCard gameId={game.id} gameName={game.name} code={game.invite_code} isHost={isHost} />
                )}

                <section aria-labelledby="players-heading" className="flex flex-col gap-2">
                    <div className="flex items-baseline justify-between">
                        <h2 id="players-heading" className="font-display text-lg font-semibold">
                            Players
                        </h2>
                        {game.phase === "writing" && (
                            <span className="text-sm text-ink-muted">
                                {submitted} of {game.players.length} submitted
                            </span>
                        )}
                    </div>
                    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
                        {game.players.map((p) => {
                            const name = p.profile?.display_name ?? "Player";
                            return (
                                <li key={p.user_id} className="flex min-h-14 items-center gap-3 px-3">
                                    <Avatar name={name} size="sm" />
                                    <span className="flex-1 truncate">
                                        {name}
                                        {p.user_id === profile.id && <span className="text-ink-muted"> (you)</span>}
                                    </span>
                                    {p.role === "host" && <Badge>Host</Badge>}
                                    {game.phase === "writing" &&
                                        (p.goals_submitted_at ? (
                                            <Badge tone="accent">✓ Submitted</Badge>
                                        ) : (
                                            <span className="text-sm text-ink-muted">Writing…</span>
                                        ))}
                                </li>
                            );
                        })}
                    </ul>
                </section>
            </Page>
        </>
    );
}
