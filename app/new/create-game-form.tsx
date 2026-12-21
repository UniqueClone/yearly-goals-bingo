"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Button, Card, Input } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import { ownGoalCount } from "@/lib/game";
import { createClient } from "@/lib/supabase/client";

/** Value for <input type="datetime-local"> in local time. */
function toLocalInput(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function daysFromNow(days: number, hour = 21): Date {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d;
}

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

export function CreateGameForm() {
    const router = useRouter();
    const toast = useToast();
    const now = new Date();
    const defaultSeason = now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear();

    const [name, setName] = useState("");
    const [season, setSeason] = useState(defaultSeason);
    const [writingDeadline, setWritingDeadline] = useState(toLocalInput(daysFromNow(3)));
    const [reviewDeadline, setReviewDeadline] = useState(toLocalInput(daysFromNow(8)));
    const [freeSquare, setFreeSquare] = useState(true);
    const [freeRandom, setFreeRandom] = useState(false);
    const [friendGoal, setFriendGoal] = useState(true);
    const [friendHidden, setFriendHidden] = useState(true);
    const [winCondition, setWinCondition] = useState<"line" | "any_n">("line");
    const [winTarget, setWinTarget] = useState(5);
    const [confirm, setConfirm] = useState(false);
    const [thresholdMode, setThresholdMode] = useState<"majority" | "fixed">("majority");
    const [threshold, setThreshold] = useState(2);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const goals = useMemo(
        () =>
            ownGoalCount({ gridSize: 5, freeSquare, freeSquareRandom: freeRandom, friendGoal, winCondition, winTarget }),
        [freeSquare, freeRandom, friendGoal, winCondition, winTarget],
    );

    async function submit(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const seasonEnd = new Date(season, 11, 31, 23, 59, 59);
        const { data, error } = await createClient().rpc("create_game", {
            p_name: name.trim(),
            p_season_year: season,
            p_season_ends_at: seasonEnd.toISOString(),
            p_writing_deadline: writingDeadline ? new Date(writingDeadline).toISOString() : undefined,
            p_review_deadline: reviewDeadline ? new Date(reviewDeadline).toISOString() : undefined,
            p_free_square: freeSquare,
            p_free_square_random: freeSquare && freeRandom,
            p_friend_goal: friendGoal,
            p_friend_goal_hidden: friendHidden,
            p_win_condition: winCondition,
            p_win_target: winCondition === "line" ? 5 : winTarget,
            p_require_confirmation: confirm,
            p_challenge_threshold: thresholdMode === "fixed" ? threshold : undefined,
        });
        if (error || !data) {
            setBusy(false);
            setError(friendlyError(error));
            return;
        }
        toast({ title: "Game created", tone: "success" });
        router.push(`/g/${data}`);
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-4">
            <Input
                label="Game name"
                placeholder="e.g. The 2027 crew"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
            />
            <Input
                label="Season"
                type="number"
                min={2026}
                max={2100}
                required
                value={season}
                onChange={(e) => setSeason(Number(e.target.value))}
            />
            <Input
                label="Goal writing deadline"
                type="datetime-local"
                value={writingDeadline}
                onChange={(e) => setWritingDeadline(e.target.value)}
                hint="A target for everyone. You decide when to move on."
            />
            <Input
                label="Review deadline"
                type="datetime-local"
                value={reviewDeadline}
                onChange={(e) => setReviewDeadline(e.target.value)}
                hint="When too-easy goals must be replaced by."
            />

            <Card className="flex flex-col gap-1">
                <p className="font-medium">
                    5×5 card · {goals} own goals{friendGoal ? " · 1 friend goal" : ""}
                    {freeSquare ? " · 1 free square" : ""}
                </p>
                <p className="text-sm text-ink-muted">
                    {winCondition === "line"
                        ? "First to complete a row, column or diagonal wins."
                        : `First to complete any ${winTarget} goals wins.`}
                </p>
            </Card>

            <details className="group rounded-lg border border-border bg-surface p-4">
                <summary className="min-h-11 cursor-pointer content-center font-medium">Change the rules</summary>
                <div className="mt-2 flex flex-col gap-2">
                    <Toggle label="Free square" hint="Counts as done from the start." checked={freeSquare} onChange={setFreeSquare} />
                    {freeSquare && (
                        <Toggle
                            label="Put the free square somewhere random"
                            hint="Otherwise it's in the centre."
                            checked={freeRandom}
                            onChange={setFreeRandom}
                        />
                    )}
                    <Toggle
                        label="Friend goal"
                        hint="Everyone gets one goal picked by the group."
                        checked={friendGoal}
                        onChange={setFriendGoal}
                    />
                    {friendGoal && (
                        <Toggle
                            label="Keep friend goals secret until the reveal"
                            checked={friendHidden}
                            onChange={setFriendHidden}
                        />
                    )}
                    <Toggle
                        label="Completions need a friend to confirm"
                        checked={confirm}
                        onChange={setConfirm}
                    />

                    <fieldset className="flex flex-col gap-1 pt-2">
                        <legend className="font-medium">How to win</legend>
                        <label className="flex min-h-11 items-center gap-3">
                            <input type="radio" name="win" checked={winCondition === "line"} onChange={() => setWinCondition("line")} className="size-5" />
                            A line of 5 (row, column or diagonal)
                        </label>
                        <label className="flex min-h-11 items-center gap-3">
                            <input type="radio" name="win" checked={winCondition === "any_n"} onChange={() => setWinCondition("any_n")} className="size-5" />
                            Any number of goals
                        </label>
                        {winCondition === "any_n" && (
                            <Input label="Goals needed to win" type="number" min={1} max={25} value={winTarget} onChange={(e) => setWinTarget(Number(e.target.value))} />
                        )}
                    </fieldset>

                    <fieldset className="flex flex-col gap-1 pt-2">
                        <legend className="font-medium">Too-easy votes needed to force a replacement</legend>
                        <label className="flex min-h-11 items-center gap-3">
                            <input type="radio" name="threshold" checked={thresholdMode === "majority"} onChange={() => setThresholdMode("majority")} className="size-5" />
                            Majority of the other players
                        </label>
                        <label className="flex min-h-11 items-center gap-3">
                            <input type="radio" name="threshold" checked={thresholdMode === "fixed"} onChange={() => setThresholdMode("fixed")} className="size-5" />
                            A fixed number
                        </label>
                        {thresholdMode === "fixed" && (
                            <Input label="Votes needed" type="number" min={1} max={50} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} />
                        )}
                    </fieldset>
                    <p className="text-sm text-ink-muted">Rules lock once goal writing opens.</p>
                </div>
            </details>

            {error && <p role="alert" className="text-danger">{error}</p>}
            <Button type="submit" size="lg" block loading={busy}>
                Create game
            </Button>
        </form>
    );
}
