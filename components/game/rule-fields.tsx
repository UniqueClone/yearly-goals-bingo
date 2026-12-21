"use client";

import type { ReactNode } from "react";
import { Card, Input } from "@/components/ui";
import { ownGoalCount, type RuleSummaryInput } from "@/lib/game";

function Toggle({
    label,
    hint,
    checked,
    onChange,
}: {
    label: string;
    hint?: ReactNode;
    checked: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1">
            <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
                className="mt-0.5 size-5 shrink-0 accent-(--primary)"
            />
            <span className="flex flex-col">
                <span className="font-medium">{label}</span>
                {hint && <span className="text-sm text-ink-muted">{hint}</span>}
            </span>
        </label>
    );
}

/** One-card summary of what the chosen rules mean. */
export function RulesPreview({ rules }: { rules: RuleSummaryInput }) {
    return (
        <Card className="flex flex-col gap-1">
            <p className="font-medium">
                {rules.gridSize}×{rules.gridSize} card · {ownGoalCount(rules)} own goals
                {rules.friendGoal ? " · 1 friend goal" : ""}
                {rules.freeSquare ? " · 1 free square" : ""}
            </p>
            <p className="text-sm text-ink-muted">
                {rules.winCondition === "line"
                    ? "First to complete a row, column or diagonal wins."
                    : `First to complete any ${rules.winTarget} goals wins.`}
            </p>
        </Card>
    );
}

/** The game's rule settings, shared by Create game and Game settings. */
export function RuleFields({ rules, onChange }: { rules: RuleSummaryInput; onChange: (rules: RuleSummaryInput) => void }) {
    const set = (patch: Partial<RuleSummaryInput>) => onChange({ ...rules, ...patch });
    return (
        <div className="flex flex-col gap-2">
            <Toggle
                label="Free square"
                hint="Counts as done from the start."
                checked={rules.freeSquare}
                onChange={(freeSquare) => set({ freeSquare, freeSquareRandom: freeSquare && rules.freeSquareRandom })}
            />
            {rules.freeSquare && (
                <Toggle
                    label="Put the free square somewhere random"
                    hint="Otherwise it's in the centre."
                    checked={rules.freeSquareRandom}
                    onChange={(freeSquareRandom) => set({ freeSquareRandom })}
                />
            )}
            <Toggle
                label="Friend goal"
                hint="Everyone gets one goal picked by the group."
                checked={rules.friendGoal}
                onChange={(friendGoal) => set({ friendGoal })}
            />
            {rules.friendGoal && (
                <Toggle
                    label="Keep friend goals secret until the reveal"
                    checked={rules.friendGoalHidden}
                    onChange={(friendGoalHidden) => set({ friendGoalHidden })}
                />
            )}
            <Toggle
                label="Completions need a friend to confirm"
                checked={rules.requireConfirmation}
                onChange={(requireConfirmation) => set({ requireConfirmation })}
            />

            <fieldset className="flex flex-col gap-1 pt-2">
                <legend className="font-medium">How to win</legend>
                <label className="flex min-h-11 items-center gap-3">
                    <input type="radio" name="win" checked={rules.winCondition === "line"} onChange={() => set({ winCondition: "line", winTarget: 5 })} className="size-5" />
                    A line of 5 (row, column or diagonal)
                </label>
                <label className="flex min-h-11 items-center gap-3">
                    <input type="radio" name="win" checked={rules.winCondition === "any_n"} onChange={() => set({ winCondition: "any_n" })} className="size-5" />
                    Any number of goals
                </label>
                {rules.winCondition === "any_n" && (
                    <Input label="Goals needed to win" type="number" min={1} max={25} required value={rules.winTarget || ""} onChange={(e) => set({ winTarget: Number(e.target.value) })} />
                )}
            </fieldset>

            <fieldset className="flex flex-col gap-1 pt-2">
                <legend className="font-medium">Too-easy votes needed to force a replacement</legend>
                <label className="flex min-h-11 items-center gap-3">
                    <input type="radio" name="threshold" checked={rules.challengeThreshold === null} onChange={() => set({ challengeThreshold: null })} className="size-5" />
                    Majority of the other players
                </label>
                <label className="flex min-h-11 items-center gap-3">
                    <input type="radio" name="threshold" checked={rules.challengeThreshold !== null} onChange={() => set({ challengeThreshold: rules.challengeThreshold ?? 2 })} className="size-5" />
                    A fixed number
                </label>
                {rules.challengeThreshold !== null && (
                    <Input label="Votes needed" type="number" min={1} max={50} required value={rules.challengeThreshold || ""} onChange={(e) => set({ challengeThreshold: Number(e.target.value) })} />
                )}
            </fieldset>
            <p className="text-sm text-ink-muted">Rules lock once goal writing opens.</p>
        </div>
    );
}
