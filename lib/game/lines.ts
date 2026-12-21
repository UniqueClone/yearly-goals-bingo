import { cellIndex, type GameRules } from "./rules";

/** Every winning line (rows, columns, both diagonals) as row-major cell indexes. */
export function winningLines(gridSize: number): number[][] {
    const lines: number[][] = [];
    const range = [...Array(gridSize).keys()];
    for (const r of range) lines.push(range.map((c) => cellIndex(r, c, gridSize)));
    for (const c of range) lines.push(range.map((r) => cellIndex(r, c, gridSize)));
    lines.push(range.map((i) => cellIndex(i, i, gridSize)));
    lines.push(range.map((i) => cellIndex(i, gridSize - 1 - i, gridSize)));
    return lines;
}

/** Lines whose cells are all done. `done` holds cell indexes, free square included. */
export function completedLines(done: ReadonlySet<number>, gridSize: number): number[][] {
    return winningLines(gridSize).filter((line) => line.every((i) => done.has(i)));
}

/**
 * The line closest to completion (fewest missing cells). Ties go to the
 * first line in `winningLines` order: rows, columns, then diagonals.
 */
export function nearestLine(
    done: ReadonlySet<number>,
    gridSize: number,
): { line: number[]; missing: number } {
    let best = { line: [] as number[], missing: Infinity };
    for (const line of winningLines(gridSize)) {
        const missing = line.filter((i) => !done.has(i)).length;
        if (missing < best.missing) best = { line, missing };
    }
    return best;
}

/** Squares still needed for a bingo under the game's win condition. 0 = bingo. */
export function squaresToBingo(done: ReadonlySet<number>, rules: GameRules): number {
    if (rules.winCondition === "any_n") {
        return Math.max(0, rules.winTarget - done.size);
    }
    return nearestLine(done, rules.gridSize).missing;
}

/**
 * The cells that make the bingo, or null if there is none. In line mode the
 * first completed line; in any-N mode all done cells, sorted.
 */
export function bingoCells(done: ReadonlySet<number>, rules: GameRules): number[] | null {
    if (squaresToBingo(done, rules) > 0) return null;
    if (rules.winCondition === "any_n") return [...done].sort((a, b) => a - b);
    return completedLines(done, rules.gridSize)[0];
}
