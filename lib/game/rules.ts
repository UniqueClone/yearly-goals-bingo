export type WinCondition = "line" | "any_n";

/** The rule settings the game logic depends on (a subset of a `games` row). */
export interface GameRules {
    gridSize: number;
    freeSquare: boolean;
    freeSquareRandom: boolean;
    friendGoal: boolean;
    winCondition: WinCondition;
    /** Squares needed in `any_n` mode; ignored in `line` mode. */
    winTarget: number;
}

export const DEFAULT_RULES: GameRules = {
    gridSize: 5,
    freeSquare: true,
    freeSquareRandom: false,
    friendGoal: true,
    winCondition: "line",
    winTarget: 5,
};

/** Own goals each player writes: grid² − friend goal − free square. */
export function ownGoalCount(rules: GameRules): number {
    return (
        rules.gridSize * rules.gridSize -
        Number(rules.friendGoal) -
        Number(rules.freeSquare)
    );
}

/**
 * Too-easy flags that force a replacement: a majority of the other players, or
 * the fixed number, capped so it can always be reached. Mirrors
 * `bingo.flags_to_replace()`.
 */
export function flagsToReplace(challengeThreshold: number | null, playerCount: number): number {
    const others = playerCount - 1;
    return Math.max(1, Math.min(challengeThreshold ?? Math.floor(others / 2) + 1, others));
}

export function cellCount(gridSize: number): number {
    return gridSize * gridSize;
}

/** Row-major cell index. */
export function cellIndex(row: number, col: number, gridSize: number): number {
    return row * gridSize + col;
}

export function cellPosition(
    index: number,
    gridSize: number,
): { row: number; col: number } {
    return { row: Math.floor(index / gridSize), col: index % gridSize };
}

/**
 * The fixed free-square cell. For odd grids it is the true centre; for even
 * grids there is no centre, so it is the lower-right of the middle four.
 */
export function centreIndex(gridSize: number): number {
    const mid = Math.floor(gridSize / 2);
    return cellIndex(mid, mid, gridSize);
}
