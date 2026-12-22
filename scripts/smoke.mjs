// End-to-end smoke test against the local stack: real email-code sign-in
// (read from Mailpit), RPCs through the API, the email link, and rendered
// pages with a real session cookie.
//
// Needs: `pnpm db:reset` (seeded), the app running on :3000.
// Usage: node scripts/smoke.mjs

import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
    readFileSync(".env.local", "utf8")
        .split("\n")
        .filter((l) => l.includes("="))
        .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const APP = process.env.APP_URL ?? "http://localhost:3000";
const MAILPIT = "http://127.0.0.1:54324";

let failures = 0;
function check(name, ok, extra = "") {
    console.log(`${ok ? "ok  " : "FAIL"} ${name}${!ok && extra ? ` (${extra})` : ""}`);
    if (!ok) failures++;
}

async function latestEmail(to) {
    for (let i = 0; i < 20; i++) {
        const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}&limit=1`);
        const { messages } = await res.json();
        if (messages?.length) {
            const msg = await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
            await fetch(`${MAILPIT}/api/v1/messages`, { method: "DELETE", body: JSON.stringify({ IDs: [messages[0].ID] }) });
            return msg;
        }
        await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error(`No email for ${to}`);
}

async function requestCode(email, next = "/") {
    const anon = createClient(URL_, KEY, { auth: { persistSession: false } });
    const { error } = await anon.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${APP}/auth/confirm?next=${encodeURIComponent(next)}` },
    });
    if (error) throw error;
    const msg = await latestEmail(email);
    return {
        code: msg.Text.match(/\b(\d{6})\b/)?.[1],
        link: msg.HTML.match(/href="([^"]*token_hash[^"]*)"/)?.[1]?.replaceAll("&amp;", "&"),
        subject: msg.Subject,
    };
}

/** Signs in with the emailed code; returns an API client and the app cookie header. */
async function signIn(email) {
    const { code } = await requestCode(email);
    const jar = new Map();
    const ssr = createServerClient(URL_, KEY, {
        db: { schema: "bingo" },
        cookies: {
            getAll: () => [...jar].map(([name, value]) => ({ name, value })),
            setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
        },
    });
    const { error } = await ssr.auth.verifyOtp({ email, token: code, type: "email" });
    if (error) throw error;
    const cookie = [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
    return { db: ssr, cookie };
}

async function page(path, cookie) {
    const res = await fetch(`${APP}${path}`, { headers: cookie ? { cookie } : {}, redirect: "manual" });
    return { status: res.status, location: res.headers.get("location"), html: (await res.text()).replaceAll("<!-- -->", ""), headers: res.headers };
}

// Start with an empty mailbox so old emails can't be mistaken for new ones.
await fetch(`${MAILPIT}/api/v1/messages`, { method: "DELETE" });

// --- Signed out -------------------------------------------------------------
const home = await page("/");
check("signed-out home redirects to sign-in", home.status === 307 && home.location?.includes("/sign-in"), `${home.status} ${home.location}`);
const deep = await page("/new");
check("deep link keeps ?next", deep.location?.includes("next=%2Fnew"), deep.location);
check("sign-in page renders", (await page("/sign-in")).html.includes("Email me a code"));
check("manifest is public", (await page("/manifest.webmanifest")).status === 200);

const admin = createClient(URL_, KEY, { db: { schema: "bingo" }, auth: { persistSession: false } });
const { data: badPreview } = await admin.rpc("preview_game", { p_code: "ZZZZZZZZ" });
check("anon preview of unknown code is empty", Array.isArray(badPreview) && badPreview.length === 0);
const anonJoin = await admin.rpc("join_game", { p_code: "ZZZZZZZZ" });
check("anon cannot call join_game over the API", anonJoin.error?.code === "42501", JSON.stringify(anonJoin.error));

// --- Email ------------------------------------------------------------------
const email = await requestCode("erin@example.test", "/settings");
check("email has a 6-digit code", /^\d{6}$/.test(email.code ?? ""), email.code);
check("email subject is branded", email.subject === "Your Goals Bingo sign-in code", email.subject);
check("email link goes to /auth/confirm with next", email.link?.startsWith(`${APP}/auth/confirm?next=%2Fsettings&token_hash=`), email.link);
const confirm = await fetch(email.link, { redirect: "manual" });
check("email link signs in and redirects to next", confirm.status === 307 && confirm.headers.get("location")?.endsWith("/settings"), `${confirm.status} ${confirm.headers.get("location")}`);
check("email link sets the session cookie", (confirm.headers.get("set-cookie") ?? "").includes("auth-token"));

// --- Signed in as Dave ------------------------------------------------------
const dave = await signIn("dave@example.test");
const { data: me } = await dave.db.rpc("me");
check("me() returns the profile", me?.display_name === "Dave", JSON.stringify(me));

const { data: games } = await dave.db.from("games").select("id, name, phase, invite_code").order("name");
check("dave sees his 6 seeded games", games?.length === 6, JSON.stringify(games));
const writing = games.find((g) => g.name === "Writing crew");

const { data: daveGoals } = await dave.db.from("goals").select("id").eq("game_id", writing.id);
check("dave sees only his own 9 draft goals", daveGoals?.length === 9, String(daveGoals?.length));

const goals = Array.from({ length: 23 }, (_, i) => ({ id: crypto.randomUUID(), title: `Dave smoke goal ${i + 1}` }));
const saved = await dave.db.rpc("save_goals", { p_game_id: writing.id, p_goals: goals });
check("save_goals over the API", saved.data?.length === 23, JSON.stringify(saved.error));
const submitted = await dave.db.rpc("submit_goals", { p_game_id: writing.id });
check("submit_goals over the API", !submitted.error, JSON.stringify(submitted.error));
const notHost = await dave.db.rpc("advance_phase", { p_game_id: writing.id });
check("non-host advance is refused with a friendly detail", notHost.error?.message === "not_host" && notHost.error?.details === "Only the host can do that.", JSON.stringify(notHost.error));

const homeIn = await page("/", dave.cookie);
check("home renders for a signed-in user", homeIn.status === 200 && homeIn.html.includes("Writing crew"), String(homeIn.status));
const hub = await page(`/g/${writing.id}`, dave.cookie);
check("hub renders players and submitted count", hub.html.includes("4 of 6 submitted"), hub.html.match(/\d of \d submitted/)?.[0]);
const editor = await page(`/g/${writing.id}/goals`, dave.cookie);
check("goals editor shows saved goals", editor.html.includes("Dave smoke goal 23"));
const stranger = await page(`/g/00000000-0000-0000-0000-000000000000`, dave.cookie);
check("unknown game is a 404", stranger.status === 404, String(stranger.status));
const join = await page(`/join/${writing.invite_code}`, dave.cookie);
check("join page for a member links to the game", join.html.includes("Open the game"));

// --- Friend goals -----------------------------------------------------------
const { data: people } = await dave.db.from("profiles").select("id, display_name");
const idOf = (name) => people.find((p) => p.display_name === name)?.id;
const friendsGame = games.find((g) => g.name === "Friend goals crew");
const proposed = await dave.db.rpc("propose_friend_goal", { p_game_id: friendsGame.id, p_target_id: idOf("Alice"), p_title: "Dave smoke idea" });
check("propose_friend_goal over the API", !proposed.error, JSON.stringify(proposed.error));
const suggest = await page(`/g/${friendsGame.id}/friends`, dave.cookie);
check("suggestions page shows my suggestion", suggest.html.includes("Dave smoke idea"), String(suggest.status));

const votingGame = games.find((g) => g.name === "Voting crew");
const { data: ideas } = await dave.db.from("friend_goal_proposals").select("id, target_id").eq("game_id", votingGame.id);
check("suggestions for dave are hidden from him", ideas?.length > 0 && ideas.every((i) => i.target_id !== idOf("Dave")), JSON.stringify(ideas));
const voted = await dave.db.rpc("vote_friend_goal", { p_game_id: votingGame.id, p_proposal_id: ideas.find((i) => i.target_id === idOf("Alice")).id });
check("vote_friend_goal over the API", !voted.error, JSON.stringify(voted.error));
const vote = await page(`/g/${votingGame.id}/friends`, dave.cookie);
check("voting page shows ideas for others, none for dave", vote.html.includes("idea for Alice") && !vote.html.includes("idea for Dave"), String(vote.status));
const votingHub = await page(`/g/${votingGame.id}`, dave.cookie);
check("hub shows voting progress", votingHub.html.includes("1 of 5 votes"), votingHub.html.match(/\d of \d votes/)?.[0]);
const notMine = await page(`/g/${votingGame.id}/settings`, dave.cookie);
check("game settings are host only", notMine.status === 307 && notMine.location?.endsWith(`/g/${votingGame.id}`), `${notMine.status} ${notMine.location}`);

// --- Review -----------------------------------------------------------------
const reviewGame = games.find((g) => g.name === "Review crew");
const { data: reviewGoals } = await dave.db.from("goals").select("id, owner_id, kind, title, is_placeholder").eq("game_id", reviewGame.id);
check("dave can't see his own friend goal", reviewGoals?.length > 100 && !reviewGoals.some((g) => g.owner_id === idOf("Dave") && g.kind === "friend"));
const bobGoal = reviewGoals.find((g) => g.title === "Bob goal 2");
const flagged = await dave.db.rpc("flag_goal", { p_goal_id: bobGoal.id, p_note: "Dave smoke flag" });
check("flag_goal over the API", !flagged.error, JSON.stringify(flagged.error));
const placeholder = reviewGoals.find((g) => g.owner_id === idOf("Dave") && g.is_placeholder);
const replaced = await dave.db.rpc("replace_goal", { p_goal_id: placeholder.id, p_title: "Dave smoke replacement" });
check("replace_goal over the API", !replaced.error, JSON.stringify(replaced.error));
const review = await page(`/g/${reviewGame.id}/review`, dave.cookie);
check("review page shows the flag and the new goal", review.html.includes("Dave: “Dave smoke flag”") && /Flagged by [^<]*Dave/.test(review.html) && review.html.includes("Dave smoke replacement"), String(review.status));
check("review page lists dave's 13 remaining placeholders", review.html.includes("Your goals to replace (13)"), review.html.match(/to replace \(\d+\)/)?.[0]);
const reviewHub = await page(`/g/${reviewGame.id}`, dave.cookie);
check("hub links to what dave has left", reviewHub.html.includes("Replace 13 of your goals"), reviewHub.html.match(/Replace \d+ of your goals/)?.[0]);

// --- Reveal -----------------------------------------------------------------
const alice = await signIn("alice@example.test");
const reviewHubHost = await page(`/g/${reviewGame.id}`, alice.cookie);
check("host can force the reveal from the hub", reviewHubHost.html.includes("Reveal the boards anyway"));
const reveal = await alice.db.rpc("advance_phase", { p_game_id: reviewGame.id, p_force: true });
check("advance_phase reveals the boards over the API", reveal.data === "active", JSON.stringify(reveal.error));
const { data: cells } = await dave.db.from("board_cells").select("player_id, is_free").eq("game_id", reviewGame.id);
check("dave can read all 6 boards", cells?.length === 150 && cells.filter((c) => c.is_free).length === 6, String(cells?.length));
const activeHub = await page(`/g/${reviewGame.id}`, dave.cookie);
check("hub renders once the game is in play", activeHub.status === 200 && activeHub.html.includes("Reveal your board"), String(activeHub.status));
const firstLook = await page(`/g/${reviewGame.id}/board`, dave.cookie);
check("board page starts with the reveal", firstLook.html.includes("Your board is ready"), String(firstLook.status));
const seen = await dave.db.rpc("mark_reveal_seen", { p_game_id: reviewGame.id });
check("mark_reveal_seen over the API", !seen.error, JSON.stringify(seen.error));
const boardPage = await page(`/g/${reviewGame.id}/board`, dave.cookie);
check("then shows every board", boardPage.html.includes("Replay the reveal") && boardPage.html.includes("Alice&#x27;s board"), String(boardPage.status));
const early = await page(`/g/${votingGame.id}/board`, dave.cookie);
check("no board page before the reveal", early.status === 307 && early.location?.endsWith(`/g/${votingGame.id}`), `${early.status} ${early.location}`);

// --- A new player joins by invite ------------------------------------------
const lobby = games.find((g) => g.name === "Lobby crew");
const newbie = await signIn(`newbie-${Date.now()}@example.test`);
const joinPage = await page(`/join/${lobby.invite_code}`, newbie.cookie);
check("invite page shows the game and host", joinPage.html.includes("Lobby crew") && joinPage.html.includes("Alice invited you"));
const joined = await newbie.db.rpc("join_game", { p_code: lobby.invite_code.toLowerCase() });
check("new user joins by invite code", joined.data === lobby.id, JSON.stringify(joined.error));

// --- New users are asked their name ----------------------------------------
const gameAsNewbie = await page(`/g/${lobby.id}`, newbie.cookie);
check(
    "new user is sent to the name prompt with next",
    gameAsNewbie.status === 307 && gameAsNewbie.location?.includes(`/welcome?next=${encodeURIComponent(`/g/${lobby.id}`)}`),
    `${gameAsNewbie.status} ${gameAsNewbie.location}`,
);
check("name prompt renders", (await page("/welcome", newbie.cookie)).html.includes("What should your friends call you?"));
const named = await newbie.db.rpc("update_profile", { p_display_name: "Newbie" });
check("saving a name marks it as chosen", Boolean(named.data?.name_set_at), JSON.stringify(named.error));
const gameNamed = await page(`/g/${lobby.id}`, newbie.cookie);
check("named user reaches the game", gameNamed.status === 200, String(gameNamed.status));
const welcomeAgain = await page(`/welcome?next=${encodeURIComponent(`/g/${lobby.id}`)}`, newbie.cookie);
check("name prompt skips to next once named", welcomeAgain.status === 307 && welcomeAgain.location?.endsWith(`/g/${lobby.id}`), `${welcomeAgain.status} ${welcomeAgain.location}`);

console.log(failures ? `\n${failures} check(s) failed` : "\nAll smoke checks passed");
process.exit(failures ? 1 : 0);
