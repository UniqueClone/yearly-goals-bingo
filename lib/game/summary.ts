import { ownGoalCount, type GameRules } from "./rules";

/** Everything a player needs to know about a game's rules before it starts. */
export interface RuleSummaryInput extends GameRules {
    friendGoalHidden: boolean;
    requireConfirmation: boolean;
    /** Too-easy votes that force a replacement; null = majority of the other players. */
    challengeThreshold: number | null;
}

/** The rule columns of a `games` row. */
export interface GameRuleColumns {
    grid_size: number;
    free_square: boolean;
    free_square_random: boolean;
    friend_goal: boolean;
    friend_goal_hidden: boolean;
    win_condition: GameRules["winCondition"];
    win_target: number;
    require_confirmation: boolean;
    challenge_threshold: number | null;
}

export function rulesFromGame(game: GameRuleColumns): RuleSummaryInput {
    return {
        gridSize: game.grid_size,
        freeSquare: game.free_square,
        freeSquareRandom: game.free_square_random,
        friendGoal: game.friend_goal,
        friendGoalHidden: game.friend_goal_hidden,
        winCondition: game.win_condition,
        winTarget: game.win_target,
        requireConfirmation: game.require_confirmation,
        challengeThreshold: game.challenge_threshold,
    };
}

export interface RuleLine {
    key: "card" | "friend" | "free" | "win" | "confirm" | "review";
    icon: string;
    text: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Plain-language rules, in the order a player meets them. */
export function describeRules(rules: RuleSummaryInput): RuleLine[] {
    const n = rules.gridSize;
    const lines: RuleLine[] = [
        {
            key: "card",
            icon: "✍️",
            text: `You write ${plural(ownGoalCount(rules), "goal")} for your ${n}×${n} card.`,
        },
    ];

    if (rules.friendGoal) {
        lines.push({
            key: "friend",
            icon: "🤝",
            text: rules.friendGoalHidden
                ? "Your friends write 1 more goal for you. It stays secret until the boards are revealed, unless there's a tie and you pick."
                : "Your friends write 1 more goal for you, and you'll see it before the boards are revealed.",
        });
    }

    if (rules.freeSquare) {
        const where = rules.freeSquareRandom
            ? "A random square"
            : n % 2 === 1
              ? "The centre square"
              : "One of the middle squares";
        lines.push({ key: "free", icon: "⭐", text: `${where} is free and counts as done from the start.` });
    }

    lines.push({
        key: "win",
        icon: "🏆",
        text:
            rules.winCondition === "line"
                ? `First to complete a row, column or diagonal of ${n} wins.`
                : `First to complete any ${plural(rules.winTarget, "goal")} wins.`,
    });

    lines.push({
        key: "confirm",
        icon: "✅",
        text: rules.requireConfirmation
            ? "A friend has to confirm each goal you tick off."
            : "You tick off your own goals. No one needs to confirm them.",
    });

    const voters =
        rules.challengeThreshold === null
            ? "most of the other players vote"
            : rules.challengeThreshold === 1
              ? "anyone votes"
              : `${rules.challengeThreshold} players vote`;
    lines.push({
        key: "review",
        icon: "🧐",
        text: `Before the reveal, if ${voters} a goal too easy, it has to be replaced.`,
    });

    return lines;
}
