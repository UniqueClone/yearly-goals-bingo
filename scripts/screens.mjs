// Screenshots of the main screens at phone width, light and dark, for a
// quick visual check. Needs the seeded local stack and the app on :3000.
// Usage: node scripts/screens.mjs [outDir]

import { chromium } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, readFileSync } from "node:fs";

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
const out = process.argv[2] ?? "screens";
mkdirSync(out, { recursive: true });

async function sessionCookies(email) {
    await fetch(`${MAILPIT}/api/v1/messages`, { method: "DELETE" });
    const anon = createClient(URL_, KEY, { auth: { persistSession: false } });
    await anon.auth.signInWithOtp({ email });
    let code;
    for (let i = 0; i < 20 && !code; i++) {
        await new Promise((r) => setTimeout(r, 250));
        const { messages } = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`)).json();
        if (messages?.length) code = messages[0].Snippet.match(/\b(\d{6})\b/)?.[1];
    }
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
    const host = new URL(APP).hostname;
    return { db: ssr, cookies: [...jar].map(([name, value]) => ({ name, value, domain: host, path: "/" })) };
}

const browser = await chromium.launch();
async function shoot(name, path, cookies, scheme = "light", fullPage = true) {
    const context = await browser.newContext({
        viewport: { width: 375, height: 812 },
        deviceScaleFactor: 2,
        colorScheme: scheme,
        isMobile: true,
        hasTouch: true,
    });
    if (cookies) await context.addCookies(cookies);
    const page = await context.newPage();
    await page.goto(`${APP}${path}`, { waitUntil: "networkidle" });
    await page.screenshot({ path: `${out}/${name}-${scheme}.png`, fullPage });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (overflow) console.log(`WARN horizontal overflow on ${name}`);
    await context.close();
}

const alice = await sessionCookies("alice@example.test");
const dave = await sessionCookies("dave@example.test");
const { data: games } = await alice.db.from("games").select("id, name, invite_code");
const byName = Object.fromEntries(games.map((g) => [g.name, g]));

await shoot("sign-in", "/sign-in");
await shoot("join-signed-out", `/join/${byName["Lobby crew"].invite_code}`);
for (const scheme of ["light", "dark"]) {
    await shoot("home", "/", alice.cookies, scheme);
    await shoot("hub-writing", `/g/${byName["Writing crew"].id}`, alice.cookies, scheme);
    await shoot("friends-suggest", `/g/${byName["Friend goals crew"].id}/friends`, alice.cookies, scheme);
    await shoot("friends-vote", `/g/${byName["Voting crew"].id}/friends`, alice.cookies, scheme);
    await shoot("review", `/g/${byName["Review crew"].id}/review`, alice.cookies, scheme);
    await shoot("goals-editor", `/g/${byName["Writing crew"].id}/goals`, dave.cookies, scheme, false);
}
await shoot("hub-lobby", `/g/${byName["Lobby crew"].id}`, alice.cookies);
await shoot("hub-voting", `/g/${byName["Voting crew"].id}`, alice.cookies);
await shoot("hub-review", `/g/${byName["Review crew"].id}`, alice.cookies);
await shoot("game-settings", `/g/${byName["Lobby crew"].id}/settings`, alice.cookies);
await shoot("new-game", "/new", alice.cookies);
await shoot("offline", "/offline");
// The last two change data: the first visit to a board is its reveal.
const playing = byName["Playing crew"].id;
await shoot("board-reveal", `/g/${playing}/board`, alice.cookies);
await alice.db.rpc("mark_reveal_seen", { p_game_id: playing });
for (const scheme of ["light", "dark"]) await shoot("board", `/g/${playing}/board`, alice.cookies, scheme);
await browser.close();
console.log(`Saved screenshots to ${out}/`);
