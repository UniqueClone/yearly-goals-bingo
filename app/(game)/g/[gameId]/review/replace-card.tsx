"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, Input, Textarea } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { FlagList, type Flag } from "./flag-list";

/** Writes a new goal in place of a flagged goal or a placeholder. */
export function ReplaceCard({
    goalId,
    heading,
    flagged = false,
    flags = [],
}: {
    goalId: string;
    heading: string;
    /** Flagged as too easy, as opposed to never written. */
    flagged?: boolean;
    flags?: Flag[];
}) {
    const router = useRouter();
    const toast = useToast();
    const [title, setTitle] = useState("");
    const [details, setDetails] = useState("");
    const [busy, setBusy] = useState(false);

    async function save(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        const { error } = await createClient().rpc("replace_goal", { p_goal_id: goalId, p_title: title, p_details: details });
        setBusy(false);
        toast(error ? { title: friendlyError(error), tone: "error" } : { title: "Goal saved", tone: "success" });
        // Also after an error: someone else may have settled this goal first.
        router.refresh();
    }

    return (
        <Card>
            <form onSubmit={save} className="flex flex-col gap-3">
                <div>
                    <h3 className="font-medium break-words">{heading}</h3>
                    {flagged && <p className="text-sm text-ink-muted">The group flagged this as too easy.</p>}
                    <FlagList flags={flags} />
                </div>
                <Input
                    label={`New goal for: ${heading}`}
                    hideLabel
                    placeholder={flagged ? "Something more of a stretch" : "Write a goal"}
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                />
                {title.trim() && (
                    <>
                        <Textarea
                            label={`Details for: ${heading}`}
                            hideLabel
                            rows={2}
                            maxLength={1000}
                            placeholder="What counts as done? (optional)"
                            value={details}
                            onChange={(e) => setDetails(e.target.value)}
                        />
                        <Button type="submit" block loading={busy}>
                            Save goal
                        </Button>
                    </>
                )}
            </form>
        </Card>
    );
}
