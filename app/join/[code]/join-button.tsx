"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

/** Joins the game. With `auto`, joins straight away (after signing in from the invite). */
export function JoinButton({ code, auto }: { code: string; auto: boolean }) {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const started = useRef(false);

    async function join() {
        setBusy(true);
        setError(null);
        const { data, error } = await createClient().rpc("join_game", { p_code: code });
        if (error || !data) {
            setBusy(false);
            setError(friendlyError(error));
            return;
        }
        router.replace(`/g/${data}?joined=1`);
    }

    useEffect(() => {
        if (auto && !started.current) {
            started.current = true;
            void join();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
    }, [auto]);

    return (
        <div className="flex flex-col gap-2">
            <Button size="lg" block loading={busy} onClick={join}>
                Join game
            </Button>
            {error && <p role="alert" className="text-center text-danger">{error}</p>}
        </div>
    );
}
