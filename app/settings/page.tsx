import type { Metadata } from "next";
import { AppHeader, Page } from "@/components/app-header";
import { Button, Card } from "@/components/ui";
import { requireProfile } from "@/lib/data";
import { NameForm } from "./name-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
    const profile = await requireProfile("/settings");
    return (
        <>
            <AppHeader title="Settings" back={{ href: "/", label: "Back to your games" }} />
            <Page>
                <Card>
                    <NameForm initialName={profile.display_name} />
                </Card>
                <form action="/auth/sign-out" method="post">
                    <Button type="submit" variant="secondary" block>
                        Sign out
                    </Button>
                </form>
            </Page>
        </>
    );
}
