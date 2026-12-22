"use client";

import { useState } from "react";
import type { Board } from "@/lib/game";
import { BoardCarousel } from "./board-carousel";
import { Reveal } from "./reveal";

export interface PlayerBoard extends Board {
    playerId: string;
    name: string;
    isMe: boolean;
}

/** The reveal the first time, then everyone's boards. */
export function BoardScreen({
    gameId,
    gridSize,
    boards,
    startAt,
    revealSeen,
}: {
    gameId: string;
    gridSize: number;
    /** The viewer's own board comes first. */
    boards: PlayerBoard[];
    startAt: number;
    revealSeen: boolean;
}) {
    const [revealing, setRevealing] = useState(!revealSeen);
    function show(reveal: boolean) {
        setRevealing(reveal);
        window.scrollTo(0, 0);
    }

    if (revealing) {
        return <Reveal gameId={gameId} gridSize={gridSize} board={boards[0]} onDone={() => show(false)} />;
    }
    return <BoardCarousel gridSize={gridSize} boards={boards} startAt={startAt} onReplay={() => show(true)} />;
}
