"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

export type CellState = "todo" | "done" | "pending" | "free" | "in-winning-line";

export interface BingoCell {
    index: number;
    title: string;
    state: CellState;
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
    label: string;
    className?: string;
}

/**
 * The bingo grid. Announced as a grid to screen readers, navigable with the
 * arrow keys (one tab stop), and renders any grid size.
 */
export function BingoCard({ gridSize, cells, onSelect, highlight = [], label, className }: BingoCardProps) {
    const [focus, setFocus] = useState(0);
    const refs = useRef<Array<HTMLDivElement | null>>([]);
    const highlighted = new Set(highlight);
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
                        return (
                            <div
                                role="gridcell"
                                key={index}
                                ref={(el) => {
                                    refs.current[index] = el;
                                }}
                                tabIndex={index === focus ? 0 : -1}
                                aria-label={`Row ${row + 1}, column ${col + 1}: ${title || "empty"}, ${stateLabels[state]}`}
                                onKeyDown={(e) => onKeyDown(e, index)}
                                onFocus={() => setFocus(index)}
                                onClick={onSelect ? () => onSelect(index) : undefined}
                                className={cn(
                                    "relative flex min-h-11 min-w-0 items-center justify-center overflow-hidden rounded-sm border p-1 text-center",
                                    "text-[clamp(0.5625rem,2.4vw,0.8125rem)] leading-tight transition-colors duration-(--dur-base)",
                                    stateClasses[state],
                                    onSelect && "cursor-pointer active:scale-95",
                                    highlighted.has(index) && state !== "in-winning-line" && "ring-2 ring-accent ring-inset",
                                )}
                            >
                                <span className="line-clamp-3 break-words hyphens-auto" aria-hidden>
                                    {state === "free" ? title || "Free" : title}
                                </span>
                                {(state === "done" || state === "in-winning-line") && (
                                    <span aria-hidden className="absolute top-0.5 right-1 text-[0.625rem]">
                                        ✓
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            ))}
        </div>
    );
}
