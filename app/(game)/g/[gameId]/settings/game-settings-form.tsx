"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { RuleFields, RulesPreview } from "@/components/game/rule-fields";
import { Button, Card, Input } from "@/components/ui";
import { DateTimeInput } from "@/components/ui/date-time-input";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import type { RuleSummaryInput } from "@/lib/game";
import { createClient } from "@/lib/supabase/client";

export function GameSettingsForm({
    gameId,
    initialName,
    initialWritingDeadline,
    initialReviewDeadline,
    initialRules,
    rulesEditable,
}: {
    gameId: string;
    initialName: string;
    initialWritingDeadline: string | null;
    initialReviewDeadline: string | null;
    initialRules: RuleSummaryInput;
    rulesEditable: boolean;
}) {
    const router = useRouter();
    const toast = useToast();
    const [name, setName] = useState(initialName);
    const [writingDeadline, setWritingDeadline] = useState(initialWritingDeadline);
    const [reviewDeadline, setReviewDeadline] = useState(initialReviewDeadline);
    const [rules, setRules] = useState(initialRules);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function submit(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        // Rule keys are refused outside the lobby, so only send them there.
        const rulePatch = rulesEditable
            ? {
                  free_square: rules.freeSquare,
                  free_square_random: rules.freeSquareRandom,
                  friend_goal: rules.friendGoal,
                  friend_goal_hidden: rules.friendGoalHidden,
                  win_condition: rules.winCondition,
                  win_target: rules.winTarget,
                  require_confirmation: rules.requireConfirmation,
                  challenge_threshold: rules.challengeThreshold,
              }
            : {};
        const { error } = await createClient().rpc("update_game", {
            p_game_id: gameId,
            p_patch: {
                name: name.trim(),
                writing_deadline: writingDeadline,
                review_deadline: reviewDeadline,
                ...rulePatch,
            },
        });
        if (error) {
            setBusy(false);
            setError(friendlyError(error));
            return;
        }
        toast({ title: "Settings saved", tone: "success" });
        router.push(`/g/${gameId}`);
        router.refresh();
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-4">
            <Input label="Game name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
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
            {rulesEditable ? (
                <>
                    <RulesPreview rules={rules} />
                    <Card>
                        <RuleFields rules={rules} onChange={setRules} />
                    </Card>
                </>
            ) : (
                <p className="text-sm text-ink-muted">The rules locked when goal writing opened.</p>
            )}
            {error && <p role="alert" className="text-danger">{error}</p>}
            <Button type="submit" size="lg" block loading={busy}>
                Save settings
            </Button>
        </form>
    );
}
