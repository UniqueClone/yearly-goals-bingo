"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Textarea } from "@/components/ui";
import { Sheet } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

/** Flags a friend's goal as too easy, with an optional note, or takes the flag back. */
export function FlagButton({ goalId, title, flagged }: { goalId: string; title: string; flagged: boolean }) {
    const router = useRouter();
    const toast = useToast();
    const [open, setOpen] = useState(false);
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);

    async function run(flag: boolean) {
        setBusy(true);
        const db = createClient();
        const { error } = flag
            ? await db.rpc("flag_goal", { p_goal_id: goalId, p_note: note })
            : await db.rpc("unflag_goal", { p_goal_id: goalId });
        setBusy(false);
        if (error) {
            toast({ title: friendlyError(error), tone: "error" });
        } else {
            setOpen(false);
            setNote("");
        }
        // Also after an error: the goal may have just been replaced.
        router.refresh();
    }

    if (flagged) {
        return (
            <Button variant="secondary" className="shrink-0" loading={busy} aria-label={`Remove your flag from ${title}`} onClick={() => run(false)}>
                Unflag
            </Button>
        );
    }
    return (
        <Sheet
            open={open}
            onOpenChange={setOpen}
            title="Too easy?"
            description={title}
            trigger={
                <Button variant="ghost" className="shrink-0" aria-label={`Flag ${title} as too easy`}>
                    Flag
                </Button>
            }
        >
            <div className="flex flex-col gap-3">
                <Textarea
                    label="Why? (optional)"
                    hint="Everyone will see your name and note."
                    rows={2}
                    maxLength={500}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                />
                <Button size="lg" block loading={busy} onClick={() => run(true)}>
                    Flag as too easy
                </Button>
            </div>
        </Sheet>
    );
}
