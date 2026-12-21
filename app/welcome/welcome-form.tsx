"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

export function WelcomeForm({ next }: { next: string }) {
    const router = useRouter();
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function submit(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const { error } = await createClient().rpc("update_profile", { p_display_name: name });
        if (error) {
            setBusy(false);
            setError(friendlyError(error));
            return;
        }
        router.replace(next);
        router.refresh();
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-4">
            <Input
                label="Your name"
                name="name"
                autoComplete="given-name"
                hint="This is how friends see you in every game. You can change it later in Settings."
                required
                autoFocus
                maxLength={50}
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={error}
            />
            <Button type="submit" size="lg" block loading={busy} disabled={name.trim() === ""}>
                Continue
            </Button>
        </form>
    );
}
