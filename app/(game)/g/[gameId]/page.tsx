import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader, Page } from "@/components/app-header";
import { AdvanceButton } from "@/components/game/advance-button";
import { InviteCard } from "@/components/game/invite-card";
import { LiveRefresh } from "@/components/game/live-refresh";
import { RulesCard } from "@/components/game/rules-card";
import { canEditSettings, currentDeadline, nextAction } from "@/components/game/next-action";
import { Avatar, Badge, buttonClasses, Card, Stepper } from "@/components/ui";
import {
    getFriendGoalProgress,
    getGame,
    getReviewProgress,
    requireProfile,
    type FriendGoalProgress,
    type GameSummary,
    type ReviewProgress,
} from "@/lib/data";
import { formatDateTime, relativeDeadline } from "@/lib/format";
import { flagsToReplace, ownGoalCount, PHASE_TITLES, phasesFor, rulesFromGame } from "@/lib/game";

export async function generateMetadata({ params }: PageProps<"/g/[gameId]">): Promise<Metadata> {
    const game = await getGame((await params).gameId);
    return { title: game?.name ?? "Game" };
}

function phaseIntro(game: GameSummary): string {
    const goals = ownGoalCount(rulesFromGame(game));
    switch (game.phase) {
        case "lobby":
            return "Share the invite link. Once everyone's in, the host opens goal writing.";
        case "writing":
            return `Everyone writes ${goals} goals in private. Nobody sees them until review.`;
        case "friend_goals":
            if (game.friend_voting_closed_at) return "Voting has closed. Anyone with a tie picks their own winner before review opens.";
            return game.friend_voting_opened_at
                ? "Vote for the best suggestion for each friend. If it's a tie, they pick for themselves."
                : "Suggest a goal for each friend. Once everyone has a suggestion, the host opens voting.";
        case "review": {
            const needed = flagsToReplace(game.challenge_threshold, game.players.length);
            return `Everyone's goals are visible. Flag any that look too easy: ${needed} ${needed === 1 ? "flag means" : "flags mean"} a goal has to be replaced.`;
        }
        case "active":
            return "Boards are revealed! Tap a square to read the goal, and swipe to see your friends' boards.";
        case "finished":
            return "The season is over. Here's how everyone did.";
    }
}

/** Host's advance control: label, readiness and forcing per phase. */
function advanceControl(game: GameSummary, progress: FriendGoalProgress[], review: ReviewProgress[]) {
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
                forceWarning: `${pending} ${pending === 1 ? "player hasn't" : "players haven't"} submitted. Missing goals become placeholders they can replace during review.`,
            };
        case "friend_goals": {
            const uncovered = progress.filter((p) => !p.has_suggestion).length;
            const without = `${uncovered} ${uncovered === 1 ? "player has" : "players have"} no suggestion yet.`;
            if (!game.friend_voting_opened_at) {
                return {
                    action: "open_friend_voting" as const,
                    label: "Open voting",
                    ready: uncovered === 0,
                    criteria: uncovered === 0 ? "Everyone has at least one suggestion. Suggestions close when voting opens." : without,
                    forceWarning: `${without} They'll get a placeholder friend goal.`,
                };
            }
            if (game.friend_voting_closed_at) {
                const picking = progress.filter((p) => p.needs_pick).length;
                const waiting = `${picking} ${picking === 1 ? "player still has" : "players still have"} to pick from a tie.`;
                return {
                    label: "Move on to review",
                    ready: picking === 0,
                    criteria: picking > 0 ? waiting : "All the friend goals are settled.",
                    forceWarning: `${waiting} Moving on settles it at random.`,
                };
            }
            const voting = progress.filter((p) => p.votes_cast < p.votes_needed).length;
            const waiting = `${voting} ${voting === 1 ? "player still has" : "players still have"} votes to cast.`;
            return {
                label: "Close voting",
                ready: voting === 0 && uncovered === 0,
                criteria: voting > 0 ? waiting : uncovered > 0 ? without : "All the votes are in. Anyone with a tie picks their own winner next.",
                forceWarning: [
                    voting > 0 && `${waiting} The votes so far will decide.`,
                    uncovered > 0 && `${without} They'll get a placeholder friend goal.`,
                ]
                    .filter(Boolean)
                    .join(" "),
            };
        }
        case "review": {
            const unsettled = review.filter((p) => p.to_replace > 0 || p.friend_goal_missing).length;
            const waiting = `${unsettled} ${unsettled === 1 ? "player still has" : "players still have"} goals to settle.`;
            return {
                label: "Reveal the boards",
                ready: unsettled === 0,
                criteria: unsettled > 0 ? waiting : "Every goal is settled. Revealing deals everyone's board and can't be undone.",
                forceWarning: `${waiting} Flagged goals and placeholders go on their boards as they are. This can't be undone.`,
            };
        }
        default:
            return null;
    }
}

/** What a player still has to settle during review. */
function ReviewStatus({ progress }: { progress?: ReviewProgress }) {
    if (!progress) return null;
    if (progress.to_replace > 0) return <span className="text-sm text-ink-muted">{progress.to_replace} to replace</span>;
    if (progress.friend_goal_missing) return <span className="text-sm text-ink-muted">Needs a friend goal</span>;
    return <Badge tone="accent">✓ Settled</Badge>;
}

/** How far a player is through suggesting or voting. */
function FriendStatus({
    progress,
    friends,
    voting,
    closed,
}: {
    progress?: FriendGoalProgress;
    friends: number;
    voting: boolean;
    closed: boolean;
}) {
    if (!progress) return null;
    if (closed) {
        return progress.needs_pick ? <span className="text-sm text-ink-muted">Picking…</span> : <Badge tone="accent">✓ Settled</Badge>;
    }
    const [count, total] = voting ? [progress.votes_cast, progress.votes_needed] : [progress.suggested, friends];
    if (count >= total) return <Badge tone="accent">✓ {voting ? "Voted" : "Suggested"}</Badge>;
    return (
        <span className="text-sm text-ink-muted">
            {count} of {total} {voting ? "votes" : "suggested"}
        </span>
    );
}

export default async function GameHubPage({ params, searchParams }: PageProps<"/g/[gameId]">) {
    const { gameId } = await params;
    const { joined } = await searchParams;
    const profile = await requireProfile(`/g/${gameId}`);
    const game = await getGame(gameId);
    if (!game) notFound();

    const progress = game.phase === "friend_goals" ? await getFriendGoalProgress(game.id) : [];
    const review = game.phase === "review" ? await getReviewProgress(game.id) : [];
    const reviewOf = new Map(review.map((p) => [p.user_id, p]));
    const toReplace = reviewOf.get(profile.id)?.to_replace ?? 0;
    const progressOf = new Map(progress.map((p) => [p.user_id, p]));
    // During picking, only players with a tie have anything to do.
    const canAct = !game.friend_voting_closed_at || progressOf.get(profile.id)?.needs_pick;
    const isHost = game.host_id === profile.id;
    const action = nextAction(game, profile.id);
    const deadline = currentDeadline(game);
    const control = isHost ? advanceControl(game, progress, review) : null;
    const submitted = game.players.filter((p) => p.goals_submitted_at).length;

    return (
        <>
            <LiveRefresh gameId={game.id} votes={game.phase === "friend_goals"} />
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
                    {game.phase === "friend_goals" && canAct && (
                        <Link href={action.href} className={buttonClasses({ block: true, size: "lg" })}>
                            {game.friend_voting_closed_at ? "Pick your friend goal" : action.label}
                        </Link>
                    )}
                    {game.phase === "review" && (
                        <Link href={action.href} className={buttonClasses({ block: true, size: "lg" })}>
                            {toReplace > 0 ? `Replace ${toReplace} of your goals` : action.label}
                        </Link>
                    )}
                    {["active", "finished"].includes(game.phase) && (
                        <Link href={action.href} className={buttonClasses({ block: true, size: "lg" })}>
                            {action.label}
                        </Link>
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
                            action={"action" in control ? control.action : undefined}
                            forceWarning={"forceWarning" in control ? control.forceWarning : undefined}
                        />
                        {canEditSettings(game, profile.id) && (
                            <Link href={`/g/${game.id}/settings`} className={buttonClasses({ variant: "ghost", block: true })}>
                                {game.phase === "lobby" ? "Edit rules and deadlines" : "Edit name and deadlines"}
                            </Link>
                        )}
                    </Card>
                )}

                <RulesCard rules={rulesFromGame(game)} open={game.phase === "lobby"} />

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
                                    {game.phase === "review" && <ReviewStatus progress={reviewOf.get(p.user_id)} />}
                                    {game.phase === "friend_goals" && (
                                        <FriendStatus
                                            progress={progressOf.get(p.user_id)}
                                            friends={game.players.length - 1}
                                            voting={Boolean(game.friend_voting_opened_at)}
                                            closed={Boolean(game.friend_voting_closed_at)}
                                        />
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </section>
            </Page>
        </>
    );
}
