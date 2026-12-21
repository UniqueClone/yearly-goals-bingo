import { describe, expect, it } from "vitest";
import cases from "./fixtures/bingo-cases.json";
import {
    DEFAULT_RULES,
    bingoCells,
    centreIndex,
    describeRules,
    flagsToReplace,
    layoutCard,
    nearestLine,
    ownGoalCount,
    rankPlayers,
    squaresToBingo,
    winningLines,
    type GameRules,
    type RandomInt,
    type RuleSummaryInput,
} from ".";

function rulesFor(partial: Partial<GameRules>): GameRules {
    return { ...DEFAULT_RULES, ...partial };
}

/** Deterministic RandomInt from a seed (mulberry32). */
function seeded(seed: number): RandomInt {
    let a = seed;
    return (n) => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
    };
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `g${i}`);

describe("ownGoalCount", () => {
    it("is 23 for the default rules", () => {
        expect(ownGoalCount(DEFAULT_RULES)).toBe(23);
    });
    it("drops the friend goal and free square when off", () => {
        expect(ownGoalCount(rulesFor({ friendGoal: false }))).toBe(24);
        expect(ownGoalCount(rulesFor({ freeSquare: false }))).toBe(24);
        expect(ownGoalCount(rulesFor({ friendGoal: false, freeSquare: false }))).toBe(25);
        expect(ownGoalCount(rulesFor({ gridSize: 3 }))).toBe(7);
    });
});

describe("winningLines", () => {
    it.each([3, 4, 5])("has 2n + 2 lines of n cells for %ix%i", (n) => {
        const lines = winningLines(n);
        expect(lines).toHaveLength(2 * n + 2);
        for (const line of lines) expect(line).toHaveLength(n);
    });
    it("lists rows, columns and diagonals for 3x3", () => {
        expect(winningLines(3)).toEqual([
            [0, 1, 2], [3, 4, 5], [6, 7, 8],
            [0, 3, 6], [1, 4, 7], [2, 5, 8],
            [0, 4, 8], [2, 4, 6],
        ]);
    });
});

describe("shared bingo fixtures", () => {
    it.each(cases)("$name", ({ rules, done, squaresToBingo: steps, bingoCells: cells }) => {
        const r = rulesFor(rules as Partial<GameRules>);
        const set = new Set(done);
        expect(squaresToBingo(set, r)).toBe(steps);
        expect(bingoCells(set, r)).toEqual(cells);
    });
});

describe("nearestLine", () => {
    it("prefers the first line on ties", () => {
        expect(nearestLine(new Set(), 3)).toEqual({ line: [0, 1, 2], missing: 3 });
    });
});

describe("layoutCard", () => {
    it.each([3, 4, 5])("places every goal exactly once on %ix%i with a centre free square", (n) => {
        const rules = rulesFor({ gridSize: n });
        const goals = ids(ownGoalCount(rules) + 1);
        const cells = layoutCard(goals, rules, seeded(n));
        expect(cells).toHaveLength(n * n);
        expect(cells.filter((c) => c.isFree).map((c) => c.index)).toEqual([centreIndex(n)]);
        const placed = cells.flatMap((c) => (c.goalId ? [c.goalId] : []));
        expect(placed.sort()).toEqual([...goals].sort());
    });

    it("puts the 4x4 free square at the lower-right of the middle four", () => {
        expect(centreIndex(4)).toBe(10);
    });

    it("has no free square when off", () => {
        const rules = rulesFor({ freeSquare: false });
        const cells = layoutCard(ids(25), rules, seeded(1));
        expect(cells.every((c) => !c.isFree && c.goalId)).toBe(true);
    });

    it("can place the free square at random", () => {
        const rules = rulesFor({ freeSquareRandom: true });
        const positions = new Set(
            Array.from({ length: 50 }, (_, s) =>
                layoutCard(ids(24), rules, seeded(s)).find((c) => c.isFree)!.index,
            ),
        );
        expect(positions.size).toBeGreaterThan(5);
    });

    it("rejects the wrong number of goals", () => {
        expect(() => layoutCard(ids(23), DEFAULT_RULES)).toThrow(/Expected 24/);
    });

    it("shuffles roughly uniformly", () => {
        // Each goal should land on each non-free cell about equally often.
        const rules = rulesFor({ gridSize: 3 });
        const counts = new Map<string, number>();
        const rand = seeded(42);
        const trials = 9000;
        for (let t = 0; t < trials; t++) {
            for (const c of layoutCard(ids(8), rules, rand)) {
                if (c.goalId === "g0") counts.set(String(c.index), (counts.get(String(c.index)) ?? 0) + 1);
            }
        }
        for (const count of counts.values()) {
            expect(count).toBeGreaterThan(trials / 8 * 0.85);
            expect(count).toBeLessThan(trials / 8 * 1.15);
        }
    });
});

describe("rankPlayers", () => {
    const t = (iso: string) => new Date(iso);
    it("ranks by bingo time, then distance, then completed, sharing ties", () => {
        const ranked = rankPlayers([
            { playerId: "a", bingoAt: null, squaresToBingo: 1, completed: 9 },
            { playerId: "b", bingoAt: t("2027-03-01"), squaresToBingo: 0, completed: 6 },
            { playerId: "c", bingoAt: t("2027-02-01"), squaresToBingo: 0, completed: 5 },
            { playerId: "d", bingoAt: null, squaresToBingo: 1, completed: 12 },
            { playerId: "e", bingoAt: null, squaresToBingo: 1, completed: 9 },
            { playerId: "f", bingoAt: null, squaresToBingo: 3, completed: 20 },
        ]);
        expect(ranked.map((p) => [p.playerId, p.rank])).toEqual([
            ["c", 1], ["b", 2], ["d", 3], ["a", 4], ["e", 4], ["f", 6],
        ]);
    });
});

describe("flagsToReplace", () => {
    it("is a majority of the other players by default", () => {
        expect([2, 3, 4, 5, 6].map((players) => flagsToReplace(null, players))).toEqual([1, 2, 2, 3, 3]);
    });
    it("uses a fixed number, capped at the other players", () => {
        expect(flagsToReplace(2, 6)).toBe(2);
        expect(flagsToReplace(9, 4)).toBe(3);
    });
});

describe("describeRules", () => {
    const base: RuleSummaryInput = {
        ...DEFAULT_RULES,
        friendGoalHidden: true,
        requireConfirmation: false,
        challengeThreshold: null,
    };
    const text = (r: Partial<RuleSummaryInput>) =>
        Object.fromEntries(describeRules({ ...base, ...r }).map((l) => [l.key, l.text]));

    it("explains the default game", () => {
        const t = text({});
        expect(t.card).toBe("You write 23 goals for your 5×5 card.");
        expect(t.friend).toMatch(/friends write 1 more goal for you\. It stays secret/);
        expect(t.free).toBe("The centre square is free and counts as done from the start.");
        expect(t.win).toBe("First to complete a row, column or diagonal of 5 wins.");
        expect(t.confirm).toMatch(/No one needs to confirm/);
        expect(t.review).toMatch(/most of the other players vote/);
    });

    it("leaves out the friend goal and free square when off", () => {
        const t = text({ friendGoal: false, freeSquare: false });
        expect(t.card).toBe("You write 25 goals for your 5×5 card.");
        expect(t.friend).toBeUndefined();
        expect(t.free).toBeUndefined();
    });

    it("describes the other rule options", () => {
        const t = text({
            freeSquareRandom: true,
            friendGoalHidden: false,
            winCondition: "any_n",
            winTarget: 10,
            requireConfirmation: true,
            challengeThreshold: 3,
        });
        expect(t.free).toMatch(/^A random square/);
        expect(t.friend).toMatch(/you'll see it before/);
        expect(t.win).toBe("First to complete any 10 goals wins.");
        expect(t.confirm).toMatch(/friend has to confirm/);
        expect(t.review).toMatch(/if 3 players vote/);
        expect(text({ challengeThreshold: 1 }).review).toMatch(/if anyone votes/);
    });

    it("has no centre on even grids", () => {
        expect(text({ gridSize: 4 }).free).toMatch(/^One of the middle squares/);
    });
});
