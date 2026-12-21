import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppHeader, Page } from "@/components/app-header";
import { LiveRefresh } from "@/components/game/live-refresh";
import { getFriendGoalProgress, getGame, requireProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { PickCard } from "./pick-card";
import { SuggestionCard } from "./suggestion-card";
import { VoteCard } from "./vote-card";

export const metadata: Metadata = { title: "Friend goals" };

export default async function FriendGoalsPage({ params }: PageProps<"/g/[gameId]/friends">) {
    const { gameId } = await params;
    const profile = await requireProfile(`/g/${gameId}/friends`);
    const game = await getGame(gameId);
    if (!game) notFound();
    if (game.phase !== "friend_goals") redirect(`/g/${gameId}`);

    const back = { href: `/g/${gameId}`, label: "Back to the game" };
    const voting = Boolean(game.friend_voting_opened_at);
    const supabase = await createClient();

    if (game.friend_voting_closed_at) {
        const [tied, progress] = await Promise.all([
            supabase.rpc("my_tied_suggestions", { p_game_id: gameId }),
            getFriendGoalProgress(gameId),
        ]);
        if (tied.error) throw new Error(tied.error.message);
        const waiting = progress.filter((p) => p.needs_pick).length;
        return (
            <>
                <LiveRefresh gameId={gameId} />
                <AppHeader title="Friend goals" back={back} />
                <Page>
                    {tied.data.length > 0 ? (
                        <PickCard gameId={gameId} options={tied.data} />
                    ) : (
                        <p className="text-ink-muted">
                            {waiting > 0
                                ? `Voting has closed. Waiting for ${waiting} ${waiting === 1 ? "player" : "players"} to pick from a tie.`
                                : "Voting has closed and every friend goal is settled. The host can move on to review."}
                        </p>
                    )}
                </Page>
            </>
        );
    }

    // RLS never returns suggestions or votes about the viewer.
    const [proposals, votes] = await Promise.all([
        supabase
            .from("friend_goal_proposals")
            .select("id, target_id, proposer_id, title, details")
            .eq("game_id", gameId)
            .order("id"),
        supabase.from("friend_goal_votes").select("target_id, proposal_id, voter_id").eq("game_id", gameId),
    ]);
    if (proposals.error) throw new Error(proposals.error.message);
    if (votes.error) throw new Error(votes.error.message);

    const friends = game.players
        .filter((p) => p.user_id !== profile.id)
        .map((p) => ({ id: p.user_id, name: p.profile?.display_name ?? "Player" }));

    return (
        <>
            <LiveRefresh gameId={gameId} votes={voting} />
            <AppHeader title="Friend goals" back={back} />
            <Page>
                <p className="text-ink-muted">
                    {voting
                        ? "Pick the best suggestion for each friend. You can change your vote until the host closes voting. If it's a tie, they pick for themselves."
                        : "Suggest one goal for each friend. They won't see it, and the group votes on the suggestions next."}
                </p>
                <ul className="flex flex-col gap-3">
                    {friends.map((friend) => {
                        const forFriend = proposals.data.filter((p) => p.target_id === friend.id);
                        const mine = forFriend.find((p) => p.proposer_id === profile.id);
                        return (
                            <li key={friend.id}>
                                {voting ? (
                                    <VoteCard
                                        gameId={gameId}
                                        friend={friend}
                                        // Who suggested what stays out of the vote.
                                        options={forFriend.map((p) => ({
                                            id: p.id,
                                            title: p.title,
                                            details: p.details,
                                            mine: p.proposer_id === profile.id,
                                            otherVotes: votes.data.filter((v) => v.proposal_id === p.id && v.voter_id !== profile.id).length,
                                        }))}
                                        initialVote={votes.data.find((v) => v.target_id === friend.id && v.voter_id === profile.id)?.proposal_id ?? null}
                                    />
                                ) : (
                                    <SuggestionCard
                                        gameId={gameId}
                                        friend={friend}
                                        initial={mine ? { title: mine.title, details: mine.details ?? "" } : null}
                                    />
                                )}
                            </li>
                        );
                    })}
                </ul>
            </Page>
        </>
    );
}
