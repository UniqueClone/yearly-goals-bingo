import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader, Page } from "@/components/app-header";
import { getGame, requireProfile } from "@/lib/data";
import { ownGoalCount } from "@/lib/game";
import { createClient } from "@/lib/supabase/server";
import { GoalsEditor } from "./goals-editor";

export const metadata: Metadata = { title: "Your goals" };

export default async function WriteGoalsPage({ params }: PageProps<"/g/[gameId]/goals">) {
    const { gameId } = await params;
    const profile = await requireProfile(`/g/${gameId}/goals`);
    const game = await getGame(gameId);
    if (!game) notFound();

    const supabase = await createClient();
    const { data: goals, error } = await supabase
        .from("goals")
        .select("id, title, details, status, position")
        .eq("game_id", gameId)
        .eq("owner_id", profile.id)
        .eq("kind", "own")
        .neq("status", "replaced")
        .order("position");
    if (error) throw new Error(error.message);

    const me = game.players.find((p) => p.user_id === profile.id);
    const count = ownGoalCount({
        gridSize: game.grid_size,
        freeSquare: game.free_square,
        freeSquareRandom: game.free_square_random,
        friendGoal: game.friend_goal,
        winCondition: game.win_condition,
        winTarget: game.win_target,
    });

    return (
        <>
            <AppHeader title="Your goals" back={{ href: `/g/${gameId}`, label: "Back to the game" }} />
            <Page>
                <GoalsEditor
                    gameId={gameId}
                    count={count}
                    initialGoals={goals.map((g) => ({ id: g.id, title: g.title, details: g.details }))}
                    initiallySubmitted={Boolean(me?.goals_submitted_at)}
                    editable={game.phase === "writing"}
                />
            </Page>
        </>
    );
}
