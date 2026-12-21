"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

export function NameForm({ initialName }: { initialName: string }) {
    const router = useRouter();
    const toast = useToast();
    const [name, setName] = useState(initialName);
    const [busy, setBusy] = useState(false);

    async function submit(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        const { error } = await createClient().rpc("update_profile", { p_display_name: name });
        setBusy(false);
        if (error) {
            toast({ title: friendlyError(error), tone: "error" });
            return;
        }
        toast({ title: "Name updated", tone: "success" });
        router.refresh();
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-3">
            <Input
                label="Your name"
                hint="This is how friends see you in every game."
                required
                maxLength={50}
                value={name}
                onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit" loading={busy} disabled={name.trim() === initialName}>
                Save
            </Button>
        </form>
    );
}
