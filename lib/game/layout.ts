import { cellCount, centreIndex, ownGoalCount, type GameRules } from "./rules";

export interface LayoutCell {
    index: number;
    goalId: string | null;
    isFree: boolean;
}

/** Returns a uniform random integer in [0, n). */
export type RandomInt = (n: number) => number;

export const mathRandomInt: RandomInt = (n) => Math.floor(Math.random() * n);

/**
 * Places a player's goals on their card. The server's `reveal_boards()` uses
 * the same algorithm with `gen_random_bytes`; this mirror exists for tests
 * and previews only.
 *
 * 1. Choose the free cell: the centre, or a random cell if configured.
 * 2. Fisher–Yates shuffle the goals, then fill the remaining cells in order.
 */
export function layoutCard(
    goalIds: readonly string[],
    rules: GameRules,
    randomInt: RandomInt = mathRandomInt,
): LayoutCell[] {
    const cells = cellCount(rules.gridSize);
    const expected = ownGoalCount(rules) + Number(rules.friendGoal);
    if (goalIds.length !== expected) {
        throw new Error(`Expected ${expected} goals, got ${goalIds.length}`);
    }

    let freeIndex: number | null = null;
    if (rules.freeSquare) {
        freeIndex = rules.freeSquareRandom
            ? randomInt(cells)
            : centreIndex(rules.gridSize);
    }

    const shuffled = [...goalIds];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const result: LayoutCell[] = [];
    let next = 0;
    for (let index = 0; index < cells; index++) {
        if (index === freeIndex) {
            result.push({ index, goalId: null, isFree: true });
        } else {
            result.push({ index, goalId: shuffled[next++], isFree: false });
        }
    }
    return result;
}
