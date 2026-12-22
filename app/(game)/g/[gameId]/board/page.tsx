import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppHeader, Page } from "@/components/app-header";
import { LiveRefresh } from "@/components/game/live-refresh";
import { getGame, requireProfile } from "@/lib/data";
import { buildBoard, rulesFromGame } from "@/lib/game";
import { createClient } from "@/lib/supabase/server";
import { BoardScreen, type PlayerBoard } from "./board-screen";

export const metadata: Metadata = { title: "Boards" };

export default async function BoardPage({ params, searchParams }: PageProps<"/g/[gameId]/board">) {
    const { gameId } = await params;
    const { player } = await searchParams;
    const profile = await requireProfile(`/g/${gameId}/board`);
    const game = await getGame(gameId);
    if (!game) notFound();
    if (game.phase !== "active" && game.phase !== "finished") redirect(`/g/${gameId}`);

    const supabase = await createClient();
    const { data, error } = await supabase
        .from("board_cells")
        .select("player_id, row, col, is_free, goal:goals(title, details, kind, is_placeholder, completions(status))")
        .eq("game_id", gameId);
    if (error) throw new Error(error.message);

    const rules = rulesFromGame(game);
    // The viewer's own board comes first.
    const boards: PlayerBoard[] = [...game.players]
        .sort((a, b) => Number(b.user_id === profile.id) - Number(a.user_id === profile.id))
        .map((p) => ({
            playerId: p.user_id,
            name: p.profile?.display_name ?? "Player",
            isMe: p.user_id === profile.id,
            ...buildBoard(
                data.filter((c) => c.player_id === p.user_id),
                rules,
            ),
        }));

    return (
        <>
            <LiveRefresh gameId={gameId} />
            <AppHeader title={game.name} back={{ href: `/g/${gameId}`, label: "Back to the game" }} />
            <Page>
                <BoardScreen
                    gameId={gameId}
                    gridSize={game.grid_size}
                    boards={boards}
                    startAt={Math.max(0, boards.findIndex((b) => b.playerId === player))}
                    revealSeen={Boolean(game.players.find((p) => p.user_id === profile.id)?.reveal_seen_at)}
                />
            </Page>
        </>
    );
}
