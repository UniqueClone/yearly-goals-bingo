import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Database } from "@/lib/supabase/database.types";
import { afterSignIn } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

export type Game = Database["bingo"]["Tables"]["games"]["Row"];
export type GamePlayer = Database["bingo"]["Tables"]["game_players"]["Row"];
export type Profile = Database["bingo"]["Tables"]["profiles"]["Row"];
export type Goal = Database["bingo"]["Tables"]["goals"]["Row"];
export type GamePhase = Database["bingo"]["Enums"]["game_phase"];

/**
 * The signed-in user's profile, created on first call if needed.
 * Redirects to sign-in when there is no valid session.
 */
export const loadProfile = cache(async (next?: string): Promise<Profile> => {
    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    if (!claims?.claims?.sub) {
        redirect(next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in");
    }
    const { data, error } = await supabase.rpc("me");
    if (error || !data) throw new Error(`Could not load profile: ${error?.message}`);
    return data;
});

/**
 * Like loadProfile, but also sends users who haven't chosen a display name
 * yet to the name prompt first.
 */
export const requireProfile = cache(async (next?: string): Promise<Profile> => {
    const profile = await loadProfile(next);
    const target = afterSignIn(profile, next ?? "/");
    if (target !== (next ?? "/")) redirect(target);
    return profile;
});

export interface GameSummary extends Game {
    players: Array<GamePlayer & { profile: Pick<Profile, "display_name" | "avatar_path"> | null }>;
}

/** Games the user is in, newest season first. */
export const myGames = cache(async (): Promise<GameSummary[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
        .from("games")
        .select("*, players:game_players(*, profile:profiles(display_name, avatar_path))")
        .order("season_year", { ascending: false })
        .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data as GameSummary[];
});

/** One game with its players, or null if the user isn't a member. */
export const getGame = cache(async (gameId: string): Promise<GameSummary | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase
        .from("games")
        .select("*, players:game_players(*, profile:profiles(display_name, avatar_path))")
        .eq("id", gameId)
        .order("joined_at", { referencedTable: "game_players", ascending: true })
        .maybeSingle();
    if (error && error.code !== "22P02") throw new Error(error.message); // 22P02: malformed uuid
    return (data as GameSummary | null) ?? null;
});

export type FriendGoalProgress = Database["bingo"]["Functions"]["friend_goal_progress"]["Returns"][number];

/** Per-player suggestion and vote counts during friend goals (never the suggestions). */
export const getFriendGoalProgress = cache(async (gameId: string): Promise<FriendGoalProgress[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("friend_goal_progress", { p_game_id: gameId });
    if (error) throw new Error(error.message);
    return data;
});

export type ReviewProgress = Database["bingo"]["Functions"]["review_progress"]["Returns"][number];

/** Per-player counts of goals still to replace during review. */
export const getReviewProgress = cache(async (gameId: string): Promise<ReviewProgress[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("review_progress", { p_game_id: gameId });
    if (error) throw new Error(error.message);
    return data;
});
