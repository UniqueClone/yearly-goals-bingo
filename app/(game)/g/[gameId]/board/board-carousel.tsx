"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BingoCard } from "@/components/bingo-card";
import { Avatar, Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { PlayerBoard } from "./board-screen";
import { SquareSheet } from "./square-sheet";

const scrollBehavior = (): ScrollBehavior =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

/** Everyone's boards side by side: swipe, or pick a player at the top. */
export function BoardCarousel({
    gridSize,
    boards,
    startAt,
    onReplay,
}: {
    gridSize: number;
    boards: PlayerBoard[];
    startAt: number;
    onReplay: () => void;
}) {
    const [active, setActive] = useState(startAt);
    const [selected, setSelected] = useState<number | null>(null);
    const [tracing, setTracing] = useState(false);
    const track = useRef<HTMLDivElement>(null);
    const tabs = useRef<HTMLDivElement>(null);
    const board = boards[active];

    // Open on the player in the URL, without a visible scroll.
    useLayoutEffect(() => {
        const el = track.current;
        if (el) el.scrollLeft = startAt * el.clientWidth;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- only on first render
    }, []);

    useEffect(() => {
        const strip = tabs.current;
        const tab = strip?.children[active] as HTMLElement | undefined;
        if (strip && tab) {
            strip.scrollTo({ left: tab.offsetLeft - (strip.clientWidth - tab.clientWidth) / 2, behavior: scrollBehavior() });
        }
    }, [active]);

    function onScroll() {
        const el = track.current;
        if (!el || el.clientWidth === 0) return;
        const next = Math.min(boards.length - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)));
        if (next === active) return;
        setActive(next);
        setTracing(false);
        // Keeps the board on reload and in shared links.
        window.history.replaceState(null, "", boards[next].isMe ? window.location.pathname : `?player=${boards[next].playerId}`);
    }

    function goTo(index: number) {
        const el = track.current;
        el?.scrollTo({ left: index * el.clientWidth, behavior: scrollBehavior() });
    }

    return (
        <div className="flex animate-fade-in flex-col gap-4">
            <div ref={tabs} role="group" aria-label="Players" className="relative -mx-4 flex scrollbar-none gap-1 overflow-x-auto px-4 py-1">
                {boards.map((b, i) => (
                    <button
                        key={b.playerId}
                        type="button"
                        aria-pressed={i === active}
                        onClick={() => goTo(i)}
                        className={cn(
                            "flex min-h-11 w-16 shrink-0 flex-col items-center gap-1 rounded-md py-1 text-xs transition duration-(--dur-base)",
                            i === active ? "font-semibold" : "scale-90 text-ink-muted opacity-70",
                        )}
                    >
                        <span className={cn("inline-flex rounded-full p-1 transition-colors", i === active && "bg-primary")}>
                            <Avatar name={b.name} />
                        </span>
                        <span className="max-w-full truncate">{b.isMe ? "You" : b.name}</span>
                    </button>
                ))}
            </div>

            <div ref={track} onScroll={onScroll} className="-mx-4 flex snap-x snap-mandatory scrollbar-none overflow-x-auto overscroll-x-contain">
                {boards.map((b, i) => (
                    <div key={b.playerId} inert={i !== active} className="w-full shrink-0 snap-center snap-always px-4 py-2">
                        <div className="board-slide">
                            <BingoCard
                                gridSize={gridSize}
                                label={b.isMe ? "Your board" : `${b.name}'s board`}
                                cells={b.squares.map((s) => ({
                                    index: s.index,
                                    title: s.title,
                                    state: s.state,
                                    icon: s.isFriendGoal ? "🤝" : undefined,
                                }))}
                                highlight={tracing && i === active ? b.nearest : undefined}
                                onSelect={setSelected}
                            />
                        </div>
                    </div>
                ))}
            </div>

            <div key={board.playerId} className="flex animate-rise flex-col gap-3">
                <div className="flex items-baseline justify-between gap-3">
                    <h2 className="min-w-0 truncate font-display text-xl font-semibold">{board.isMe ? "Your board" : `${board.name}'s board`}</h2>
                    <span className="shrink-0 text-sm text-ink-muted">
                        {board.done} of {board.total} done
                        {board.squaresToBingo > 0 && ` · ${board.squaresToBingo} to bingo`}
                    </span>
                </div>
                <div aria-hidden className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div
                        className="h-full origin-left rounded-full bg-primary transition-transform duration-(--dur-slow)"
                        style={{ transform: `scaleX(${board.total ? board.done / board.total : 0})` }}
                    />
                </div>
                {board.squaresToBingo === 0 ? (
                    <p className="rounded-md bg-cell-win px-4 py-3 text-center font-semibold text-cell-win-ink">Bingo! 🎉</p>
                ) : (
                    board.nearest.length > 0 && (
                        <Button variant="secondary" block aria-pressed={tracing} onClick={() => setTracing(!tracing)}>
                            {tracing ? "Hide" : "Show"} the closest line
                        </Button>
                    )
                )}
                {board.isMe && (
                    <Button variant="ghost" block onClick={onReplay}>
                        Replay the reveal
                    </Button>
                )}
            </div>

            <SquareSheet board={board} selected={selected} onSelect={setSelected} />
        </div>
    );
}
