export type Phase = "lobby" | "writing" | "friend_goals" | "review" | "active" | "finished";

export const PHASES: Array<{ key: Phase; label: string }> = [
    { key: "lobby", label: "Lobby" },
    { key: "writing", label: "Write" },
    { key: "friend_goals", label: "Friends" },
    { key: "review", label: "Review" },
    { key: "active", label: "Play" },
    { key: "finished", label: "Done" },
];

/** Phases this game goes through (friend goals can be switched off). */
export function phasesFor(friendGoal: boolean) {
    return PHASES.filter((p) => friendGoal || p.key !== "friend_goals");
}

export const PHASE_TITLES: Record<Phase, string> = {
    lobby: "Waiting for players",
    writing: "Writing goals",
    friend_goals: "Friend goals",
    review: "Review",
    active: "In play",
    finished: "Finished",
};
