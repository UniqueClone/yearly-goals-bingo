import type { GameSummary } from "@/lib/data";

export interface NextAction {
    label: string;
    href: string;
    /** True when the user has something to do now. */
    urgent: boolean;
}

/** What the user should do next in a game, for Home and the hub. */
export function nextAction(game: GameSummary, userId: string): NextAction {
    const me = game.players.find((p) => p.user_id === userId);
    const isHost = game.host_id === userId;
    const hub = `/g/${game.id}`;
    switch (game.phase) {
        case "lobby":
            return isHost
                ? { label: "Invite friends, then open goal writing", href: hub, urgent: true }
                : { label: "Waiting for the host to open goal writing", href: hub, urgent: false };
        case "writing":
            return me?.goals_submitted_at
                ? { label: "Goals submitted. You can still edit them", href: `${hub}/goals`, urgent: false }
                : { label: "Write your goals", href: `${hub}/goals`, urgent: true };
        case "friend_goals":
            if (game.friend_voting_closed_at) {
                return { label: "Voting's closed. Check if you have a tie to settle", href: `${hub}/friends`, urgent: true };
            }
            return {
                label: game.friend_voting_opened_at ? "Vote on friend goals" : "Suggest goals for your friends",
                href: `${hub}/friends`,
                urgent: true,
            };
        case "review":
            return { label: "Review everyone's goals", href: `${hub}/review`, urgent: true };
        case "active":
            return me?.reveal_seen_at
                ? { label: "Open the boards", href: `${hub}/board`, urgent: false }
                : { label: "Reveal your board", href: `${hub}/board`, urgent: true };
        case "finished":
            return { label: "See the final boards", href: `${hub}/board`, urgent: false };
    }
}

export function currentDeadline(game: GameSummary): string | null {
    if (game.phase === "writing") return game.writing_deadline;
    if (game.phase === "review") return game.review_deadline;
    return null;
}

/** The host can change the name and deadlines until play starts, and rules in the lobby. */
export function canEditSettings(game: GameSummary, userId: string): boolean {
    return game.host_id === userId && game.phase !== "active" && game.phase !== "finished";
}
