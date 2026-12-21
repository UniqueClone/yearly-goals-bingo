import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppHeader, Page } from "@/components/app-header";
import { canEditSettings } from "@/components/game/next-action";
import { getGame, requireProfile } from "@/lib/data";
import { rulesFromGame } from "@/lib/game";
import { GameSettingsForm } from "./game-settings-form";

export const metadata: Metadata = { title: "Game settings" };

export default async function GameSettingsPage({ params }: PageProps<"/g/[gameId]/settings">) {
    const { gameId } = await params;
    const profile = await requireProfile(`/g/${gameId}/settings`);
    const game = await getGame(gameId);
    if (!game) notFound();
    if (!canEditSettings(game, profile.id)) redirect(`/g/${gameId}`);

    return (
        <>
            <AppHeader title="Game settings" back={{ href: `/g/${gameId}`, label: "Back to the game" }} />
            <Page>
                <GameSettingsForm
                    gameId={gameId}
                    initialName={game.name}
                    initialWritingDeadline={game.writing_deadline}
                    initialReviewDeadline={game.review_deadline}
                    initialRules={rulesFromGame(game)}
                    rulesEditable={game.phase === "lobby"}
                />
            </Page>
        </>
    );
}
