"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar, Badge, Card } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

interface Option {
    id: string;
    title: string;
    details: string | null;
    mine: boolean;
    /** Votes from everyone except the viewer. */
    otherVotes: number;
}

function OptionText({ option }: { option: Option }) {
    return (
        <span className="flex min-w-0 flex-1 flex-col">
            <span className="break-words">
                {option.title}
                {option.mine && <span className="text-sm text-ink-muted"> (yours)</span>}
            </span>
            {option.details && <span className="text-sm break-words whitespace-pre-line text-ink-muted">{option.details}</span>}
        </span>
    );
}

function VoteCount({ count }: { count: number }) {
    return (
        <span className="shrink-0 text-sm font-medium text-ink-muted">
            {count} {count === 1 ? "vote" : "votes"}
        </span>
    );
}

export function VoteCard({
    gameId,
    friend,
    options,
    initialVote,
}: {
    gameId: string;
    friend: { id: string; name: string };
    options: Option[];
    initialVote: string | null;
}) {
    const router = useRouter();
    const toast = useToast();
    const [vote, setVote] = useState(initialVote);
    const [busy, setBusy] = useState(false);

    async function choose(id: string) {
        const previous = vote;
        setVote(id);
        setBusy(true);
        const { error } = await createClient().rpc("vote_friend_goal", { p_game_id: gameId, p_proposal_id: id });
        setBusy(false);
        if (error) {
            setVote(previous);
            toast({ title: friendlyError(error), tone: "error" });
            return;
        }
        router.refresh();
    }

    return (
        <Card>
            <fieldset disabled={busy} className="flex flex-col gap-2">
                <legend className="sr-only">Vote on a goal for {friend.name}</legend>
                <div className="flex items-center gap-3">
                    <Avatar name={friend.name} size="sm" />
                    <h2 className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{friend.name}</h2>
                    {vote && options.length > 1 && <Badge tone="accent">✓ Voted</Badge>}
                </div>
                {options.length === 0 && <p className="text-sm text-ink-muted">No one suggested a goal for {friend.name}.</p>}
                {options.length === 1 && (
                    <>
                        <OptionText option={options[0]} />
                        <p className="text-sm text-ink-muted">The only suggestion, so it wins without a vote.</p>
                    </>
                )}
                {options.length > 1 &&
                    options.map((option) => (
                        <label
                            key={option.id}
                            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-border px-3 py-2.5 has-checked:border-primary has-checked:bg-surface-2"
                        >
                            <input
                                type="radio"
                                name={`vote-${friend.id}`}
                                checked={vote === option.id}
                                onChange={() => choose(option.id)}
                                className="mt-0.5 size-5 shrink-0 accent-(--primary)"
                            />
                            <OptionText option={option} />
                            <VoteCount count={option.otherVotes + Number(vote === option.id)} />
                        </label>
                    ))}
            </fieldset>
        </Card>
    );
}
