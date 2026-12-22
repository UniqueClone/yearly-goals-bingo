import type { CellState } from "@/components/bingo-card";
import { bingoCells, nearestLine, squaresToBingo } from "./lines";
import { cellIndex, type GameRules } from "./rules";

/** A `board_cells` row with its goal and that goal's completions. */
export interface BoardCellRow {
    row: number;
    col: number;
    is_free: boolean;
    goal: {
        title: string;
        details: string | null;
        kind: "own" | "friend";
        is_placeholder: boolean;
        completions: Array<{ status: "pending" | "confirmed" | "rejected" }>;
    } | null;
}

export interface BoardSquare {
    index: number;
    title: string;
    details: string | null;
    isFree: boolean;
    isFriendGoal: boolean;
    isPlaceholder: boolean;
    state: CellState;
}

export interface Board {
    squares: BoardSquare[];
    /** Goals done and in total; the free square counts as neither. */
    done: number;
    total: number;
    squaresToBingo: number;
    /** The line closest to bingo; empty in any-N games and once there is a bingo. */
    nearest: number[];
}

/** Turns one player's stored cells into what the board screen shows. */
export function buildBoard(rows: readonly BoardCellRow[], rules: GameRules): Board {
    const has = (r: BoardCellRow, status: string) => r.goal?.completions.some((c) => c.status === status) ?? false;
    const indexOf = (r: BoardCellRow) => cellIndex(r.row, r.col, rules.gridSize);

    const marked = new Set(rows.filter((r) => r.is_free || has(r, "confirmed")).map(indexOf));
    const winning = new Set(bingoCells(marked, rules));
    const toGo = squaresToBingo(marked, rules);

    const squares = rows
        .map((r): BoardSquare => {
            const index = indexOf(r);
            let state: CellState = "todo";
            if (winning.has(index)) state = "in-winning-line";
            else if (r.is_free) state = "free";
            else if (marked.has(index)) state = "done";
            else if (has(r, "pending")) state = "pending";
            return {
                index,
                title: r.goal?.title ?? "Free",
                details: r.goal?.details ?? null,
                isFree: r.is_free,
                isFriendGoal: r.goal?.kind === "friend",
                isPlaceholder: r.goal?.is_placeholder ?? false,
                state,
            };
        })
        .sort((a, b) => a.index - b.index);

    const goals = rows.filter((r) => !r.is_free);
    return {
        squares,
        done: goals.filter((r) => marked.has(indexOf(r))).length,
        total: goals.length,
        squaresToBingo: toGo,
        nearest: rules.winCondition === "line" && toGo > 0 ? nearestLine(marked, rules.gridSize).line : [],
    };
}

/** Order squares turn over in: a diagonal wave, with the friends' goal kept for last. */
export function revealOrder(squares: readonly BoardSquare[], gridSize: number): number[] {
    const diagonal = (i: number) => Math.floor(i / gridSize) + (i % gridSize);
    return [...squares]
        .sort((a, b) => Number(a.isFriendGoal) - Number(b.isFriendGoal) || diagonal(a.index) - diagonal(b.index) || a.index - b.index)
        .map((s) => s.index);
}
