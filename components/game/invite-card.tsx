"use client";

import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

export function InviteCard({
    gameId,
    gameName,
    code: initialCode,
    isHost,
}: {
    gameId: string;
    gameName: string;
    code: string;
    isHost: boolean;
}) {
    const toast = useToast();
    const [code, setCode] = useState(initialCode);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const url = typeof window === "undefined" ? `/join/${code}` : `${window.location.origin}/join/${code}`;

    async function share() {
        const text = `Join "${gameName}" on Goals Bingo`;
        if (navigator.share) {
            try {
                await navigator.share({ title: "Goals Bingo", text, url });
                return;
            } catch (e) {
                if ((e as Error).name === "AbortError") return;
            }
        }
        await navigator.clipboard.writeText(url);
        toast({ title: "Invite link copied" });
    }

    async function regenerate() {
        setBusy(true);
        const { data, error } = await createClient().rpc("regenerate_invite_code", { p_game_id: gameId });
        setBusy(false);
        setConfirmOpen(false);
        if (error || !data) {
            toast({ title: friendlyError(error), tone: "error" });
            return;
        }
        setCode(data);
        toast({ title: "New invite link ready", description: "The old link no longer works." });
    }

    return (
        <Card className="flex flex-col gap-3">
            <div>
                <h2 className="font-display text-lg font-semibold">Invite friends</h2>
                <p className="text-sm text-ink-muted">Anyone with the link can join until goal writing closes.</p>
            </div>
            <p className="rounded-md bg-surface-2 px-3 py-2 text-center font-mono text-lg tracking-widest" aria-label={`Invite code ${code.split("").join(" ")}`}>
                {code}
            </p>
            <Button block onClick={share}>
                Share invite link
            </Button>
            {isHost && (
                <Dialog
                    open={confirmOpen}
                    onOpenChange={setConfirmOpen}
                    title="Make a new invite link?"
                    description="The current link will stop working. People who already joined stay in the game."
                    trigger={
                        <button type="button" className="min-h-11 text-sm text-ink-muted underline">
                            Reset invite link
                        </button>
                    }
                >
                    <div className="flex gap-2">
                        <Button variant="secondary" block onClick={() => setConfirmOpen(false)}>
                            Cancel
                        </Button>
                        <Button block loading={busy} onClick={regenerate}>
                            Make new link
                        </Button>
                    </div>
                </Dialog>
            )}
        </Card>
    );
}
