import type { Metadata } from "next";
import { AppHeader, Page } from "@/components/app-header";
import { requireProfile } from "@/lib/data";
import { CreateGameForm } from "./create-game-form";

export const metadata: Metadata = { title: "New game" };

export default async function NewGamePage() {
    await requireProfile("/new");
    return (
        <>
            <AppHeader title="New game" back={{ href: "/", label: "Back to your games" }} />
            <Page>
                <CreateGameForm />
            </Page>
        </>
    );
}
