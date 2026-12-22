"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BingoCard } from "@/components/bingo-card";
import { Confetti } from "@/components/confetti";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import { revealOrder } from "@/lib/game";
import { createClient } from "@/lib/supabase/client";
import type { PlayerBoard } from "./board-screen";

const STEP_MS = 75;
/** Pause before the friends' goal turns over, when it's the last one. */
const DRUMROLL_MS = 900;

/**
 * The player's own board, dealt face down. They turn squares over one at a
 * time or all at once; the reveal counts as seen when every square is up.
 */
export function Reveal({
    gameId,
    gridSize,
    board,
    onDone,
}: {
    gameId: string;
    gridSize: number;
    board: PlayerBoard;
    onDone: () => void;
}) {
    const router = useRouter();
    const [faceDown, setFaceDown] = useState<ReadonlySet<number>>(() => new Set(board.squares.map((s) => s.index)));
    const [last, setLast] = useState<number | null>(null);
    const [turningAll, setTurningAll] = useState(false);
    const timers = useRef<number[]>([]);
    const finished = faceDown.size === 0;
    const turned = board.squares.length - faceDown.size;
    const shown = board.squares.find((s) => s.index === last);

    useEffect(() => {
        const pending = timers.current;
        return () => pending.forEach((t) => window.clearTimeout(t));
    }, []);

    useEffect(() => {
        if (!finished) return;
        // If this fails, the reveal simply plays again next time.
        void createClient()
            .rpc("mark_reveal_seen", { p_game_id: gameId })
            .then(() => router.refresh());
    }, [finished, gameId, router]);

    function turn(index: number) {
        setLast(index);
        setFaceDown((prev) => {
            const next = new Set(prev);
            next.delete(index);
            return next;
        });
    }

    function turnAll() {
        const order = revealOrder(board.squares, gridSize).filter((i) => faceDown.has(i));
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            setFaceDown(new Set());
            setLast(order[order.length - 1]);
            return;
        }
        setTurningAll(true);
        const friend = board.squares.find((s) => s.isFriendGoal)?.index;
        order.forEach((index, i) => {
            const drumroll = index === friend && i > 0 ? DRUMROLL_MS : 0;
            timers.current.push(window.setTimeout(() => turn(index), i * STEP_MS + drumroll));
        });
    }

    return (
        <section aria-labelledby="reveal-heading" className="flex flex-col gap-4 overflow-x-clip">
            {finished && <Confetti />}
            <div className="text-center">
                <h2 id="reveal-heading" className="font-display text-2xl font-semibold">
                    {finished ? "That's your year!" : "Your board is ready"}
                </h2>
                <p className="text-ink-muted">
                    {finished ? "Now see what everyone else got." : "Tap a square to turn it over."}
                </p>
            </div>

            <BingoCard
                deal
                gridSize={gridSize}
                label="Your board"
                cells={board.squares.map((s) => ({ index: s.index, title: s.title, state: s.state, icon: s.isFriendGoal ? "🤝" : undefined }))}
                faceDown={faceDown}
                spotlight={shown?.isFriendGoal ? shown.index : undefined}
                onSelect={turningAll && !finished ? undefined : turn}
            />

            {/* Squares are small, so the goal just turned over is repeated here. */}
            <div className="flex min-h-20 items-center justify-center" aria-live={turningAll ? "off" : "polite"}>
                {shown && (
                    <p
                        key={shown.index}
                        className={cn(
                            "line-clamp-4 max-w-full animate-rise rounded-md px-4 py-2 text-center break-words",
                            shown.isFriendGoal ? "bg-accent text-accent-ink" : "bg-surface-2",
                        )}
                    >
                        {shown.isFriendGoal && <span className="block text-sm font-semibold">🤝 From your friends</span>}
                        {shown.isFree ? "⭐ Your free square. It's already done!" : shown.title}
                    </p>
                )}
            </div>

            {finished ? (
                <Button size="lg" block className="animate-pop" onClick={onDone}>
                    See everyone&apos;s boards
                </Button>
            ) : (
                <Button size="lg" block variant="secondary" disabled={turningAll} onClick={turnAll}>
                    {turned === 0 ? "Turn them all over" : `Turn over the other ${faceDown.size}`}
                </Button>
            )}
        </section>
    );
}
