"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, IconButton, Textarea } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

interface Row {
    id: string;
    title: string;
    details: string | null;
}

type SaveState = "saved" | "dirty" | "saving" | "error";

const SAVE_DELAY_MS = 700;

function padRows(rows: Row[], count: number): Row[] {
    const padded = rows.slice(0, count);
    while (padded.length < count) padded.push({ id: crypto.randomUUID(), title: "", details: null });
    return padded;
}

/** Optional extra detail under a goal, e.g. what counts as done. */
function GoalDetails({
    number,
    details,
    hasTitle,
    editable,
    open,
    onToggle,
    onChange,
}: {
    number: number;
    details: string | null;
    hasTitle: boolean;
    editable: boolean;
    open: boolean;
    onToggle: () => void;
    onChange: (details: string) => void;
}) {
    if (!editable) {
        return details ? <p className="py-1 pl-8 text-sm whitespace-pre-line text-ink-muted">{details}</p> : null;
    }
    if (!hasTitle && !details && !open) return null;
    return (
        <div className="pl-8">
            {open && (
                <div className="pt-2">
                    <Textarea
                        label={`Details for goal ${number}`}
                        hideLabel
                        autoFocus
                        rows={2}
                        maxLength={1000}
                        placeholder="What counts as done? (optional)"
                        value={details ?? ""}
                        onChange={(e) => onChange(e.target.value)}
                    />
                </div>
            )}
            <button
                type="button"
                aria-expanded={open}
                aria-label={open ? `Close details for goal ${number}` : `${details ? "Edit" : "Add"} details for goal ${number}`}
                onClick={onToggle}
                className="block min-h-11 w-full truncate px-1 text-left text-sm text-ink-muted"
            >
                {open ? "Done" : details || "+ Add details"}
            </button>
        </div>
    );
}

export function GoalsEditor({
    gameId,
    count,
    initialGoals,
    initiallySubmitted,
    editable,
}: {
    gameId: string;
    count: number;
    initialGoals: Row[];
    initiallySubmitted: boolean;
    editable: boolean;
}) {
    const router = useRouter();
    const toast = useToast();
    const [rows, setRows] = useState(() => padRows(initialGoals, count));
    const [saveState, setSaveState] = useState<SaveState>("saved");
    const [submitted, setSubmitted] = useState(initiallySubmitted);
    const [submitting, setSubmitting] = useState(false);
    /** Row whose details are being edited. */
    const [openId, setOpenId] = useState<string | null>(null);

    const latest = useRef(rows);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const inFlight = useRef<PromiseLike<boolean> | null>(null);
    const dirty = useRef(false);

    const filled = rows.filter((r) => r.title.trim()).length;

    /** Saves the latest rows, one request at a time, until nothing is left unsaved. */
    const save = useCallback(async (): Promise<boolean> => {
        if (inFlight.current) await inFlight.current;
        let ok = true;
        while (dirty.current) {
            dirty.current = false;
            setSaveState("saving");
            const payload = latest.current.map((r) => ({ id: r.id, title: r.title.trim(), details: r.details }));
            const run = createClient()
                .rpc("save_goals", { p_game_id: gameId, p_goals: payload })
                .then(({ data, error }) => {
                    if (error) {
                        dirty.current = true;
                        setSaveState("error");
                        toast({ title: friendlyError(error), tone: "error" });
                        return false;
                    }
                    setSubmitted((data ?? []).length > 0 && (data ?? []).every((g) => g.status === "submitted"));
                    setSaveState(dirty.current ? "dirty" : "saved");
                    return true;
                });
            inFlight.current = run;
            ok = await run;
            inFlight.current = null;
            if (!ok) break; // Leave it dirty; the next edit retries.
        }
        return ok;
    }, [gameId, toast]);

    function update(next: Row[]) {
        setRows(next);
        latest.current = next;
        dirty.current = true;
        setSaveState("dirty");
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void save(), SAVE_DELAY_MS);
    }

    function setTitle(index: number, title: string) {
        update(rows.map((r, i) => (i === index ? { ...r, title } : r)));
    }

    function setDetails(index: number, details: string) {
        update(rows.map((r, i) => (i === index ? { ...r, details } : r)));
    }

    function move(index: number, by: -1 | 1) {
        const to = index + by;
        if (to < 0 || to >= rows.length) return;
        const next = [...rows];
        [next[index], next[to]] = [next[to], next[index]];
        update(next);
        requestAnimationFrame(() => document.getElementById(`goal-${to}`)?.focus());
    }

    async function submit() {
        if (timer.current) clearTimeout(timer.current);
        setSubmitting(true);
        const saved = await save();
        if (!saved) {
            setSubmitting(false);
            return;
        }
        const { error } = await createClient().rpc("submit_goals", { p_game_id: gameId });
        setSubmitting(false);
        if (error) {
            toast({ title: friendlyError(error), tone: "error" });
            return;
        }
        setSubmitted(true);
        toast({ title: "Goals submitted 🎉", description: "You can still edit them until writing closes.", tone: "success" });
        router.refresh();
    }

    // Save when leaving the page or backgrounding the app.
    useEffect(() => {
        const flush = () => {
            if (dirty.current) void save();
        };
        const warn = (e: BeforeUnloadEvent) => {
            if (dirty.current) e.preventDefault();
        };
        document.addEventListener("visibilitychange", flush);
        window.addEventListener("beforeunload", warn);
        return () => {
            document.removeEventListener("visibilitychange", flush);
            window.removeEventListener("beforeunload", warn);
            flush();
        };
    }, [save]);

    const status: Record<SaveState, string> = {
        saved: "All changes saved",
        dirty: "Editing…",
        saving: "Saving…",
        error: "Not saved. Retrying when you edit again",
    };

    return (
        <div className="flex flex-col gap-4">
            <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 flex items-center justify-between gap-2 border-b border-border bg-bg/95 px-4 py-2 backdrop-blur">
                <div>
                    <p className="font-display text-lg font-semibold">
                        {filled} of {count}
                    </p>
                    <p className="text-xs text-ink-muted" aria-live="polite">
                        {editable ? status[saveState] : "Goal writing is closed"}
                    </p>
                </div>
                {submitted ? (
                    <Badge tone="accent">✓ Submitted</Badge>
                ) : (
                    editable && (
                        <Button onClick={submit} loading={submitting} disabled={filled < count}>
                            Submit
                        </Button>
                    )
                )}
            </div>

            {editable && !submitted && (
                <p className="text-sm text-ink-muted">
                    Only you can see these until the review step. Aim for goals that are a real stretch: the group can flag ones that look too easy.
                </p>
            )}
            {editable && submitted && filled < count && (
                <p role="status" className="rounded-md bg-cell-pending px-3 py-2 text-sm text-cell-pending-ink">
                    You emptied a goal, so your goals are no longer submitted. Fill it in and submit again.
                </p>
            )}

            <ol className="flex flex-col gap-2">
                {rows.map((row, i) => (
                    <li key={row.id} className="flex flex-col">
                        <div className="flex items-center gap-1">
                            <label htmlFor={`goal-${i}`} className="w-7 shrink-0 text-right text-sm font-semibold text-ink-muted">
                                <span className="sr-only">Goal </span>
                                {i + 1}
                            </label>
                            <input
                                id={`goal-${i}`}
                                value={row.title}
                                onChange={(e) => setTitle(i, e.target.value)}
                                maxLength={200}
                                readOnly={!editable}
                                placeholder={editable ? "A goal for this year" : ""}
                                enterKeyHint={i < rows.length - 1 ? "next" : "done"}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                        e.preventDefault();
                                        document.getElementById(`goal-${i + 1}`)?.focus();
                                    }
                                }}
                                className="min-h-11 min-w-0 flex-1 rounded-md border border-border bg-surface px-3 text-base placeholder:text-ink-muted read-only:bg-surface-2"
                            />
                            {editable && (
                                <div className="flex shrink-0">
                                    <IconButton label={`Move goal ${i + 1} up`} onClick={() => move(i, -1)} disabled={i === 0} className="size-9 min-h-11 text-sm">
                                        ↑
                                    </IconButton>
                                    <IconButton label={`Move goal ${i + 1} down`} onClick={() => move(i, 1)} disabled={i === rows.length - 1} className="size-9 min-h-11 text-sm">
                                        ↓
                                    </IconButton>
                                </div>
                            )}
                        </div>
                        <GoalDetails
                            number={i + 1}
                            details={row.details}
                            hasTitle={Boolean(row.title.trim())}
                            editable={editable}
                            open={openId === row.id}
                            onToggle={() => setOpenId(openId === row.id ? null : row.id)}
                            onChange={(details) => setDetails(i, details)}
                        />
                    </li>
                ))}
            </ol>

            {editable && !submitted && (
                <Button size="lg" block onClick={submit} loading={submitting} disabled={filled < count}>
                    {filled < count ? `${count - filled} to go` : "Submit my goals"}
                </Button>
            )}
        </div>
    );
}
