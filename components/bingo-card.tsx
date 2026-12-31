"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type CellState = "todo" | "done" | "pending" | "free" | "in-winning-line";

export interface BingoCell {
    index: number;
    title: string;
    state: CellState;
    /** Small mark in the corner, such as the friends' goal. */
    icon?: string;
}

const stateClasses: Record<CellState, string> = {
    todo: "bg-surface text-ink border-border",
    done: "bg-cell-done text-cell-done-ink border-transparent",
    pending: "bg-cell-pending text-cell-pending-ink border-transparent",
    free: "bg-accent text-accent-ink border-transparent font-semibold",
    "in-winning-line": "bg-cell-win text-cell-win-ink border-transparent font-semibold",
};

const stateLabels: Record<CellState, string> = {
    todo: "not done",
    done: "done",
    pending: "waiting for confirmation",
    free: "free square",
    "in-winning-line": "done, part of your bingo",
};

export interface BingoCardProps {
    gridSize: number;
    cells: BingoCell[];
    /** Called when a square is activated (tap, Enter or Space). Omit for a read-only card. */
    onSelect?: (index: number) => void;
    /** Cells to outline as the nearest line to bingo. */
    highlight?: number[];
    /** Squares lying face down. Pass a set (even an empty one) to let squares flip. */
    faceDown?: ReadonlySet<number>;
    /** A square to lift off the card for a moment. */
    spotlight?: number;
    /** Deal the squares onto the card when it first appears. */
    deal?: boolean;
    label: string;
    className?: string;
}

/**
 * The bingo grid. Announced as a grid to screen readers, navigable with the
 * arrow keys (one tab stop), and renders any grid size. Squares can lie face
 * down and flip over, for the reveal.
 */
export function BingoCard({ gridSize, cells, onSelect, highlight = [], faceDown, spotlight, deal, label, className }: BingoCardProps) {
    const [focus, setFocus] = useState(0);
    const refs = useRef<Array<HTMLDivElement | null>>([]);
    const byIndex = new Map(cells.map((c) => [c.index, c]));

    function move(to: number) {
        setFocus(to);
        refs.current[to]?.focus();
    }

    function onKeyDown(e: KeyboardEvent, index: number) {
        const row = Math.floor(index / gridSize);
        const col = index % gridSize;
        const last = gridSize * gridSize - 1;
        const keys: Record<string, number | undefined> = {
            ArrowRight: col < gridSize - 1 ? index + 1 : undefined,
            ArrowLeft: col > 0 ? index - 1 : undefined,
            ArrowDown: row < gridSize - 1 ? index + gridSize : undefined,
            ArrowUp: row > 0 ? index - gridSize : undefined,
            Home: row * gridSize,
            End: row * gridSize + gridSize - 1,
            PageUp: col,
            PageDown: last - (gridSize - 1 - col),
        };
        if (e.key in keys) {
            e.preventDefault();
            const to = keys[e.key];
            if (to !== undefined) move(to);
        } else if ((e.key === "Enter" || e.key === " ") && onSelect) {
            e.preventDefault();
            onSelect(index);
        }
    }

    return (
        <div
            role="grid"
            aria-label={label}
            aria-readonly={!onSelect || undefined}
            className={cn("grid aspect-square w-full gap-1", className)}
            style={{ gridTemplateRows: `repeat(${gridSize}, minmax(0, 1fr))` }}
        >
            {Array.from({ length: gridSize }, (_, row) => (
                <div
                    role="row"
                    key={row}
                    className="grid gap-1"
                    style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}
                >
                    {Array.from({ length: gridSize }, (_, col) => {
                        const index = row * gridSize + col;
                        const cell = byIndex.get(index);
                        const state = cell?.state ?? "todo";
                        const title = cell?.title ?? "";
                        const hidden = faceDown?.has(index) ?? false;
                        const traced = highlight.indexOf(index);
                        return (
                            <div
                                role="gridcell"
                                key={index}
                                ref={(el) => {
                                    refs.current[index] = el;
                                }}
                                tabIndex={index === focus ? 0 : -1}
                                aria-label={`Row ${row + 1}, column ${col + 1}: ${hidden ? "face down" : `${title || "empty"}, ${stateLabels[state]}`}`}
                                onKeyDown={(e) => onKeyDown(e, index)}
                                onFocus={() => setFocus(index)}
                                onClick={onSelect ? () => onSelect(index) : undefined}
                                style={deal ? { animationDelay: `${(row + col) * 45}ms` } : undefined}
                                className={cn(
                                    "relative min-w-0 rounded-sm perspective-midrange select-none",
                                    onSelect && "cursor-pointer transition-transform duration-(--dur-fast) active:scale-90",
                                    deal && "animate-deal",
                                    spotlight === index && "z-10 animate-spotlight",
                                )}
                            >
                                <div
                                    className={cn(
                                        "absolute inset-0 transform-3d",
                                        faceDown && "transition-transform duration-(--dur-flip) ease-(--ease-flip)",
                                        hidden && "rotate-y-180",
                                    )}
                                >
                                    <div
                                        className={cn(
                                            "absolute inset-0 flex items-center justify-center overflow-hidden rounded-sm border p-1 text-center backface-hidden",
                                            "text-[clamp(0.5625rem,2.4vw,0.8125rem)] leading-tight transition-colors duration-(--dur-base)",
                                            stateClasses[state],
                                        )}
                                    >
                                        <FitText>{state === "free" ? title || "Free" : title}</FitText>
                                        {cell?.icon && (
                                            <span aria-hidden className="absolute bottom-0 left-0.5 text-[0.625rem]">
                                                {cell.icon}
                                            </span>
                                        )}
                                        {(state === "done" || state === "in-winning-line") && (
                                            <span aria-hidden className="absolute top-0.5 right-1 text-[0.625rem]">
                                                ✓
                                            </span>
                                        )}
                                    </div>
                                    {faceDown && (
                                        <div
                                            aria-hidden
                                            className="card-back absolute inset-0 flex rotate-y-180 items-center justify-center overflow-hidden rounded-sm text-lg text-primary-ink backface-hidden"
                                            style={{ "--sheen-delay": `${(row + col) * 90}ms` } as CSSProperties}
                                        >
                                            ★
                                        </div>
                                    )}
                                </div>
                                {traced >= 0 && (
                                    <span
                                        aria-hidden
                                        className="pointer-events-none absolute inset-0 animate-trace rounded-sm ring-3 ring-primary ring-inset"
                                        style={{ animationDelay: `${traced * 80}ms` }}
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
            ))}
        </div>
    );
}

/** The smallest size a square's text shrinks to before a word may break. */
const MIN_FONT_PX = 7;

/**
 * A square's title. Shrinks the text until every word fits on its line, so a
 * long word like "Christmas" sizes down instead of breaking mid-word. Only a
 * word too long even at the smallest size is allowed to break.
 */
function FitText({ children }: { children: ReactNode }) {
    const ref = useRef<HTMLSpanElement>(null);

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;

        function fit() {
            if (!el) return;
            el.style.fontSize = "";
            el.style.overflowWrap = "";
            let size = parseFloat(getComputedStyle(el).fontSize);
            const overflows = () => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight;
            while (overflows() && size > MIN_FONT_PX) {
                size = Math.max(MIN_FONT_PX, size - 0.5);
                el.style.fontSize = `${size}px`;
            }
            if (overflows()) el.style.overflowWrap = "anywhere";
        }

        fit();
        const observer = new ResizeObserver(fit);
        if (el.parentElement) observer.observe(el.parentElement);
        return () => observer.disconnect();
    }, [children]);

    return (
        <span ref={ref} className="line-clamp-4 min-w-0" aria-hidden>
            {children}
        </span>
    );
}
