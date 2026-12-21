"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

/**
 * Host control to move the game on. When the exit criteria aren't met and
 * forcing is allowed, it asks for confirmation and force-advances.
 */
export function AdvanceButton({
    gameId,
    label,
    ready,
    forceWarning,
    action = "advance_phase",
}: {
    gameId: string;
    label: string;
    ready: boolean;
    /** Shown in the confirm dialog when forcing. Omit to disallow forcing. */
    forceWarning?: string;
    /** Friend goals have a middle step: opening voting, without changing phase. */
    action?: "advance_phase" | "open_friend_voting";
}) {
    const router = useRouter();
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const [open, setOpen] = useState(false);

    async function advance(force: boolean) {
        setBusy(true);
        const { error } = await createClient().rpc(action, { p_game_id: gameId, p_force: force });
        setBusy(false);
        setOpen(false);
        if (error) {
            toast({ title: friendlyError(error), tone: "error" });
            return;
        }
        router.refresh();
    }

    if (ready) {
        return (
            <Button size="lg" block loading={busy} onClick={() => advance(false)}>
                {label}
            </Button>
        );
    }
    if (!forceWarning) {
        return (
            <Button size="lg" block disabled>
                {label}
            </Button>
        );
    }
    return (
        <Dialog
            open={open}
            onOpenChange={setOpen}
            title="Move on anyway?"
            description={forceWarning}
            trigger={
                <Button size="lg" variant="secondary" block>
                    {label} anyway
                </Button>
            }
        >
            <div className="flex gap-2">
                <Button variant="secondary" block onClick={() => setOpen(false)}>
                    Wait
                </Button>
                <Button block loading={busy} onClick={() => advance(true)}>
                    Move on
                </Button>
            </div>
        </Dialog>
    );
}
