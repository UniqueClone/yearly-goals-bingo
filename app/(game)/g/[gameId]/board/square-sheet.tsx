"use client";

import { Badge, Button } from "@/components/ui";
import { Sheet } from "@/components/ui/dialog";
import type { PlayerBoard } from "./board-screen";

/** One square in full, with buttons to step through the rest of the board. */
export function SquareSheet({
    board,
    selected,
    onSelect,
}: {
    board: PlayerBoard;
    selected: number | null;
    onSelect: (index: number | null) => void;
}) {
    const square = board.squares.find((s) => s.index === selected);
    const step = (by: number) => {
        const count = board.squares.length;
        if (square) onSelect((square.index + by + count) % count);
    };

    return (
        <Sheet open={square !== undefined} onOpenChange={(open) => !open && onSelect(null)} title={board.isMe ? "Your board" : `${board.name}'s board`}>
            {square && (
                <div className="flex flex-col gap-5">
                    <div key={square.index} className="flex min-h-32 animate-rise flex-col items-start gap-3">
                        <p className="font-display text-2xl font-semibold break-words">{square.isFree ? "⭐ Free square" : square.title}</p>
                        {square.isFree && <p className="text-ink-muted">Counts as done from the start.</p>}
                        {square.details && <p className="break-words whitespace-pre-line text-ink-muted">{square.details}</p>}
                        <div className="flex flex-wrap gap-1">
                            {square.isFriendGoal && <Badge tone="accent">🤝 From friends</Badge>}
                            {square.isPlaceholder && <Badge>Nobody wrote this one</Badge>}
                            {square.state === "pending" && <Badge tone="warning">Waiting for confirmation</Badge>}
                            {square.state === "done" && <Badge tone="accent">✓ Done</Badge>}
                            {square.state === "in-winning-line" && <Badge tone="accent">🎉 Part of the bingo</Badge>}
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <Button variant="secondary" block onClick={() => step(-1)}>
                            <span aria-hidden>←</span> Previous
                        </Button>
                        <Button variant="secondary" block onClick={() => step(1)}>
                            Next <span aria-hidden>→</span>
                        </Button>
                    </div>
                </div>
            )}
        </Sheet>
    );
}
