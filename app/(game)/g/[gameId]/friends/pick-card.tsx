"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

/** A tied vote: the player the goal is for chooses between the top suggestions. */
export function PickCard({
    gameId,
    options,
}: {
    gameId: string;
    options: Array<{ id: string; title: string; details: string | null }>;
}) {
    const router = useRouter();
    const toast = useToast();
    const [choice, setChoice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    async function pick() {
        if (!choice) return;
        setBusy(true);
        const { error } = await createClient().rpc("pick_friend_goal", { p_game_id: gameId, p_proposal_id: choice });
        setBusy(false);
        if (error) {
            toast({ title: friendlyError(error), tone: "error" });
            return;
        }
        toast({ title: "Goal picked", tone: "success" });
        router.refresh();
    }

    return (
        <Card>
            <fieldset disabled={busy} className="flex flex-col gap-2">
                <legend className="font-display text-lg font-semibold">It&apos;s a tie, so you pick</legend>
                <p className="text-sm text-ink-muted">Your friends couldn&apos;t separate these. Choose the one that goes on your card.</p>
                {options.map((option) => (
                    <label
                        key={option.id}
                        className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-border px-3 py-2.5 has-checked:border-primary has-checked:bg-surface-2"
                    >
                        <input
                            type="radio"
                            name="pick"
                            checked={choice === option.id}
                            onChange={() => setChoice(option.id)}
                            className="mt-0.5 size-5 shrink-0 accent-(--primary)"
                        />
                        <span className="flex min-w-0 flex-1 flex-col">
                            <span className="break-words">{option.title}</span>
                            {option.details && (
                                <span className="text-sm break-words whitespace-pre-line text-ink-muted">{option.details}</span>
                            )}
                        </span>
                    </label>
                ))}
                <Button size="lg" block onClick={pick} loading={busy} disabled={!choice}>
                    Pick this goal
                </Button>
                <p className="text-sm text-ink-muted">You can&apos;t change this afterwards.</p>
            </fieldset>
        </Card>
    );
}
