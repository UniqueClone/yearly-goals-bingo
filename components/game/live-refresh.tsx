"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

/** Re-renders the page when anything happens in the game, and on returning to the app. */
export function LiveRefresh({ gameId, votes = false }: { gameId: string; /** Also follow friend goal votes. */ votes?: boolean }) {
    const router = useRouter();
    useEffect(() => {
        const supabase = createClient();
        let active = true;
        const channel = supabase
            .channel(`game:${gameId}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "bingo", table: "activity_events", filter: `game_id=eq.${gameId}` },
                () => router.refresh(),
            );
        if (votes) {
            channel.on(
                "postgres_changes",
                { event: "*", schema: "bingo", table: "friend_goal_votes", filter: `game_id=eq.${gameId}` },
                () => router.refresh(),
            );
        }
        // Attach the session first: joining without it subscribes as anon,
        // who can't read activity_events, and Realtime refuses.
        void supabase.realtime.setAuth().then(() => {
            if (active) channel.subscribe();
        });
        const onVisible = () => document.visibilityState === "visible" && router.refresh();
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            active = false;
            document.removeEventListener("visibilitychange", onVisible);
            void supabase.removeChannel(channel);
        };
    }, [gameId, router, votes]);
    return null;
}
