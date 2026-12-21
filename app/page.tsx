import Link from "next/link";
import { AppHeader, Page } from "@/components/app-header";
import { currentDeadline, nextAction } from "@/components/game/next-action";
import { AvatarStack, Badge, buttonClasses, Card, EmptyState } from "@/components/ui";
import { myGames, requireProfile } from "@/lib/data";
import { relativeDeadline } from "@/lib/format";
import { PHASE_TITLES } from "@/lib/game";

export default async function HomePage() {
    const profile = await requireProfile();
    const games = await myGames();

    return (
        <>
            <AppHeader
                title="Your games"
                actions={
                    <Link href="/settings" aria-label="Settings" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-surface-2">
                        <span aria-hidden>⚙︎</span>
                    </Link>
                }
            />
            <Page>
                <p className="text-ink-muted">Hi {profile.display_name} 👋</p>
                {games.length === 0 ? (
                    <EmptyState
                        icon="🎯"
                        title="No games yet"
                        action={
                            <Link href="/new" className={buttonClasses({ size: "lg" })}>
                                Start a game
                            </Link>
                        }
                    >
                        Start a game and invite your friends, or open an invite link someone sent you.
                    </EmptyState>
                ) : (
                    <>
                        <ul className="flex flex-col gap-3">
                            {games.map((game) => {
                                const action = nextAction(game, profile.id);
                                const deadline = currentDeadline(game);
                                return (
                                    <li key={game.id}>
                                        <Link href={action.href} className="block rounded-lg">
                                            <Card className="flex flex-col gap-3 transition-colors hover:bg-surface-2">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <h2 className="truncate font-display text-lg font-semibold">{game.name}</h2>
                                                        <p className="text-sm text-ink-muted">{game.season_year} season</p>
                                                    </div>
                                                    <Badge tone={game.phase === "active" ? "accent" : "neutral"}>
                                                        {PHASE_TITLES[game.phase]}
                                                    </Badge>
                                                </div>
                                                <div className="flex items-center justify-between gap-2">
                                                    <AvatarStack
                                                        people={game.players.map((p) => ({ name: p.profile?.display_name ?? "Player" }))}
                                                    />
                                                    {deadline && <span className="text-sm text-ink-muted">{relativeDeadline(deadline)}</span>}
                                                </div>
                                                <p className={action.urgent ? "font-medium text-primary" : "text-ink-muted"}>
                                                    {action.label} →
                                                </p>
                                            </Card>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                        <Link href="/new" className={buttonClasses({ variant: "secondary", block: true })}>
                            + New game
                        </Link>
                    </>
                )}
            </Page>
        </>
    );
}
