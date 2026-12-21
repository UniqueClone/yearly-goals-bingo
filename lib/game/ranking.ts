export interface RankInput {
    playerId: string;
    /** When the player's first bingo happened, or null if none yet. */
    bingoAt: Date | null;
    squaresToBingo: number;
    completed: number;
}

export interface Ranked extends RankInput {
    /** Competition ranking: equal players share a rank (1, 2, 2, 4). */
    rank: number;
}

/**
 * Bingo achieved (earliest first), then fewest squares to the nearest bingo,
 * then most goals completed.
 */
export function compareStanding(a: RankInput, b: RankInput): number {
    const aTime = a.bingoAt?.getTime() ?? Infinity;
    const bTime = b.bingoAt?.getTime() ?? Infinity;
    if (aTime !== bTime) return aTime < bTime ? -1 : 1;
    if (a.squaresToBingo !== b.squaresToBingo) return a.squaresToBingo - b.squaresToBingo;
    return b.completed - a.completed;
}

export function rankPlayers(players: readonly RankInput[]): Ranked[] {
    const sorted = [...players].sort(
        (a, b) => compareStanding(a, b) || a.playerId.localeCompare(b.playerId),
    );
    const ranked: Ranked[] = [];
    sorted.forEach((p, i) => {
        const prev = ranked[i - 1];
        const rank = prev && compareStanding(prev, p) === 0 ? prev.rank : i + 1;
        ranked.push({ ...p, rank });
    });
    return ranked;
}
