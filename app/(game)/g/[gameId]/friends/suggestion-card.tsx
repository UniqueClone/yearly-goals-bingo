"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Avatar, Badge, Button, Card, Input, Textarea } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

interface Suggestion {
    title: string;
    details: string;
}

const EMPTY: Suggestion = { title: "", details: "" };

export function SuggestionCard({
    gameId,
    friend,
    initial,
}: {
    gameId: string;
    friend: { id: string; name: string };
    initial: Suggestion | null;
}) {
    const router = useRouter();
    const toast = useToast();
    const [saved, setSaved] = useState(initial);
    const [draft, setDraft] = useState(initial ?? EMPTY);
    const [showDetails, setShowDetails] = useState(Boolean(initial?.details));
    const [busy, setBusy] = useState<"save" | "remove" | null>(null);

    const title = draft.title.trim();
    const details = draft.details.trim();
    const changed = title !== (saved?.title ?? "") || details !== (saved?.details ?? "");

    async function save(e: FormEvent) {
        e.preventDefault();
        setBusy("save");
        const { error } = await createClient().rpc("propose_friend_goal", {
            p_game_id: gameId,
            p_target_id: friend.id,
            p_title: title,
            p_details: details || undefined,
        });
        setBusy(null);
        if (error) {
            toast({ title: friendlyError(error), tone: "error" });
            return;
        }
        setSaved({ title, details });
        router.refresh();
    }

    async function remove() {
        setBusy("remove");
        const { error } = await createClient().rpc("withdraw_friend_goal", { p_game_id: gameId, p_target_id: friend.id });
        setBusy(null);
        if (error) {
            toast({ title: friendlyError(error), tone: "error" });
            return;
        }
        setSaved(null);
        setDraft(EMPTY);
        setShowDetails(false);
        router.refresh();
    }

    return (
        <Card>
            <form onSubmit={save} className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                    <Avatar name={friend.name} size="sm" />
                    <h2 className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{friend.name}</h2>
                    {saved && !changed && <Badge tone="accent">✓ Saved</Badge>}
                </div>
                <Input
                    label={`Your goal for ${friend.name}`}
                    hideLabel
                    placeholder={`A goal for ${friend.name}`}
                    maxLength={200}
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
                {showDetails ? (
                    <Textarea
                        label={`Details for ${friend.name}'s goal`}
                        hideLabel
                        rows={2}
                        maxLength={1000}
                        placeholder="What counts as done? (optional)"
                        value={draft.details}
                        onChange={(e) => setDraft({ ...draft, details: e.target.value })}
                    />
                ) : (
                    title && (
                        <button type="button" onClick={() => setShowDetails(true)} className="min-h-11 self-start text-sm text-ink-muted">
                            + Add details
                        </button>
                    )
                )}
                {(changed || saved) && (
                    <div className="flex gap-2">
                        {saved && (
                            <Button variant="ghost" onClick={remove} loading={busy === "remove"} disabled={busy !== null}>
                                Remove
                            </Button>
                        )}
                        {changed && (
                            <Button type="submit" block loading={busy === "save"} disabled={!title || busy !== null}>
                                {saved ? "Save changes" : "Save suggestion"}
                            </Button>
                        )}
                    </div>
                )}
            </form>
        </Card>
    );
}
