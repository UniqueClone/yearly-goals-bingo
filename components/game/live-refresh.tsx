"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

/** Re-renders the page when anything happens in the game, and on returning to the app. */
export function LiveRefresh({ gameId }: { gameId: string }) {
    const router = useRouter();
    useEffect(() => {
        const supabase = createClient();
        const channel = supabase
            .channel(`game:${gameId}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "bingo", table: "activity_events", filter: `game_id=eq.${gameId}` },
                () => router.refresh(),
            )
            .subscribe();
        const onVisible = () => document.visibilityState === "visible" && router.refresh();
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            document.removeEventListener("visibilitychange", onVisible);
            void supabase.removeChannel(channel);
        };
    }, [gameId, router]);
    return null;
}
