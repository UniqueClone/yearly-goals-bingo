import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, buildBoard, revealOrder, type BoardCellRow, type GameRules } from ".";

const rules: GameRules = { ...DEFAULT_RULES, gridSize: 3 };

/** A 3x3 board with a centre free square and a friend goal in the top-left. */
function rows(status: Record<number, "pending" | "confirmed" | "rejected"> = {}): BoardCellRow[] {
    return Array.from({ length: 9 }, (_, i) => ({
        row: Math.floor(i / 3),
        col: i % 3,
        is_free: i === 4,
        goal:
            i === 4
                ? null
                : {
                      title: `Goal ${i}`,
                      details: null,
                      kind: i === 0 ? "friend" : "own",
                      is_placeholder: false,
                      completions: status[i] ? [{ status: status[i] }] : [],
                  },
    }));
}
const states = (b: ReturnType<typeof buildBoard>) => b.squares.map((s) => s.state);

describe("buildBoard", () => {
    it("starts with only the free square marked", () => {
        const board = buildBoard(rows(), rules);
        expect(states(board).filter((s) => s !== "todo")).toEqual(["free"]);
        expect(board).toMatchObject({ done: 0, total: 8, squaresToBingo: 2, nearest: [3, 4, 5] });
        expect(board.squares[0].isFriendGoal).toBe(true);
    });
    it("sorts squares whatever order the rows come in", () => {
        expect(buildBoard(rows().reverse(), rules).squares.map((s) => s.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    });
    it("counts confirmed completions only", () => {
        const board = buildBoard(rows({ 3: "confirmed", 5: "pending", 8: "rejected" }), rules);
        expect(board).toMatchObject({ done: 1, squaresToBingo: 1, nearest: [3, 4, 5] });
        expect([board.squares[3].state, board.squares[5].state, board.squares[8].state]).toEqual(["done", "pending", "todo"]);
    });
    it("marks the winning line, free square included", () => {
        const board = buildBoard(rows({ 1: "confirmed", 3: "confirmed", 5: "confirmed" }), rules);
        expect([3, 4, 5].map((i) => board.squares[i].state)).toEqual(Array(3).fill("in-winning-line"));
        expect(board.squares[1].state).toBe("done");
        expect(board).toMatchObject({ squaresToBingo: 0, nearest: [] });
    });
    it("has no nearest line in any-N games", () => {
        const board = buildBoard(rows({ 3: "confirmed" }), { ...rules, winCondition: "any_n", winTarget: 5 });
        expect(board).toMatchObject({ squaresToBingo: 3, nearest: [] });
    });
});

describe("revealOrder", () => {
    it("goes diagonally and keeps the friends' goal for last", () => {
        expect(revealOrder(buildBoard(rows(), rules).squares, 3)).toEqual([1, 3, 2, 4, 6, 5, 7, 8, 0]);
    });
});
