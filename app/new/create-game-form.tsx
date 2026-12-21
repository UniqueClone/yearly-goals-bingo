"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { RuleFields, RulesPreview } from "@/components/game/rule-fields";
import { Button, Input } from "@/components/ui";
import { DateTimeInput } from "@/components/ui/date-time-input";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import { DEFAULT_RULES, type RuleSummaryInput } from "@/lib/game";
import { createClient } from "@/lib/supabase/client";

function daysFromNow(days: number, hour = 21): string {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
}

export function CreateGameForm() {
    const router = useRouter();
    const toast = useToast();
    const now = new Date();
    const defaultSeason = now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear();

    const [name, setName] = useState("");
    const [season, setSeason] = useState(defaultSeason);
    const [writingDeadline, setWritingDeadline] = useState<string | null>(() => daysFromNow(3));
    const [reviewDeadline, setReviewDeadline] = useState<string | null>(() => daysFromNow(8));
    const [rules, setRules] = useState<RuleSummaryInput>({
        ...DEFAULT_RULES,
        friendGoalHidden: true,
        requireConfirmation: false,
        challengeThreshold: null,
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function submit(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const seasonEnd = new Date(season, 11, 31, 23, 59, 59);
        const { data, error } = await createClient().rpc("create_game", {
            p_name: name.trim(),
            p_season_year: season,
            p_season_ends_at: seasonEnd.toISOString(),
            p_writing_deadline: writingDeadline ?? undefined,
            p_review_deadline: reviewDeadline ?? undefined,
            p_free_square: rules.freeSquare,
            p_free_square_random: rules.freeSquareRandom,
            p_friend_goal: rules.friendGoal,
            p_friend_goal_hidden: rules.friendGoalHidden,
            p_win_condition: rules.winCondition,
            p_win_target: rules.winTarget,
            p_require_confirmation: rules.requireConfirmation,
            p_challenge_threshold: rules.challengeThreshold ?? undefined,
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
            <DateTimeInput
                label="Goal writing deadline"
                value={writingDeadline}
                onChange={setWritingDeadline}
                hint="A target for everyone. You decide when to move on."
            />
            <DateTimeInput
                label="Review deadline"
                value={reviewDeadline}
                onChange={setReviewDeadline}
                hint="When too-easy goals must be replaced by."
            />

            <RulesPreview rules={rules} />

            <details className="group rounded-lg border border-border bg-surface p-4">
                <summary className="min-h-11 cursor-pointer content-center font-medium">Change the rules</summary>
                <div className="mt-2">
                    <RuleFields rules={rules} onChange={setRules} />
                </div>
            </details>

            {error && <p role="alert" className="text-danger">{error}</p>}
            <Button type="submit" size="lg" block loading={busy}>
                Create game
            </Button>
        </form>
    );
}
