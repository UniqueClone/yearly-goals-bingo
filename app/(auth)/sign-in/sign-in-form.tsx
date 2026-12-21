"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import { afterSignIn } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/client";

/**
 * Two steps: email, then the 6-digit code from the email. The code keeps
 * sign-in inside this browser (important for the installed iOS app, where
 * links open in Safari). The email also has a link as a fallback.
 */
export function SignInForm({ next, expired }: { next: string; expired: boolean }) {
    const router = useRouter();
    const [step, setStep] = useState<"email" | "code">("email");
    const [email, setEmail] = useState("");
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(
        expired ? "That sign-in link has expired or was already used. Request a new code." : null,
    );

    async function sendCode(e?: FormEvent) {
        e?.preventDefault();
        setBusy(true);
        setError(null);
        const supabase = createClient();
        const redirect = `${window.location.origin}/auth/confirm?next=${encodeURIComponent(next)}`;
        const { error } = await supabase.auth.signInWithOtp({
            email: email.trim(),
            options: { emailRedirectTo: redirect, shouldCreateUser: true },
        });
        setBusy(false);
        if (error) {
            setError(
                error.status === 429
                    ? "Too many attempts. Wait a minute and try again."
                    : "We couldn't send the email. Check the address and try again.",
            );
            return;
        }
        setStep("code");
    }

    async function verify(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const supabase = createClient();
        const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
        if (error) {
            setBusy(false);
            setError("That code didn't work. Check it, or request a new one.");
            return;
        }
        const { data: profile } = await supabase.rpc("me");
        router.replace(afterSignIn(profile, next));
        router.refresh();
    }

    if (step === "email") {
        return (
            <form onSubmit={sendCode} className="flex flex-col gap-4">
                <Input
                    label="Email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    inputMode="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    error={error}
                />
                <Button type="submit" size="lg" block loading={busy}>
                    Email me a code
                </Button>
                <p className="text-center text-sm text-ink-muted">No password needed. New here? This creates your account.</p>
            </form>
        );
    }

    return (
        <form onSubmit={verify} className="flex flex-col gap-4">
            <p className="text-center">
                We sent a 6-digit code to <strong className="break-all">{email}</strong>.
            </p>
            <Input
                label="Code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className="text-center font-mono text-2xl tracking-[0.4em]"
                error={error}
            />
            <Button type="submit" size="lg" block loading={busy} disabled={code.length !== 6}>
                Sign in
            </Button>
            <div className="flex justify-between text-sm">
                <button type="button" className="min-h-11 text-primary underline" onClick={() => setStep("email")}>
                    Use a different email
                </button>
                <button type="button" className="min-h-11 text-primary underline" onClick={() => sendCode()} disabled={busy}>
                    Resend code
                </button>
            </div>
        </form>
    );
}
