"use client";

import { Toast as RadixToast } from "radix-ui";
import { createContext, use, useCallback, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "default" | "success" | "error";

interface ToastItem {
    id: number;
    title: string;
    description?: string;
    tone: Tone;
}

type Show = (toast: { title: string; description?: string; tone?: Tone }) => void;

const ToastContext = createContext<Show | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const show = useCallback<Show>(({ title, description, tone = "default" }) => {
        setToasts((current) => [...current, { id: Date.now() + Math.random(), title, description, tone }]);
    }, []);
    const remove = (id: number) => setToasts((current) => current.filter((t) => t.id !== id));

    return (
        <ToastContext value={show}>
            <RadixToast.Provider swipeDirection="down" duration={4000}>
                {children}
                {toasts.map((t) => (
                    <RadixToast.Root
                        key={t.id}
                        onOpenChange={(open) => !open && remove(t.id)}
                        className={cn(
                            "animate-pop rounded-md px-4 py-3 shadow-card",
                            t.tone === "error" && "bg-danger text-danger-ink",
                            t.tone === "success" && "bg-primary text-primary-ink",
                            t.tone === "default" && "bg-ink text-bg",
                        )}
                    >
                        <RadixToast.Title className="font-medium">{t.title}</RadixToast.Title>
                        {t.description && (
                            <RadixToast.Description className="text-sm opacity-90">{t.description}</RadixToast.Description>
                        )}
                    </RadixToast.Root>
                ))}
                <RadixToast.Viewport className="fixed inset-x-0 bottom-0 z-[60] mx-auto flex w-full max-w-md flex-col gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none" />
            </RadixToast.Provider>
        </ToastContext>
    );
}

export function useToast(): Show {
    const show = use(ToastContext);
    if (!show) throw new Error("useToast must be used inside ToastProvider");
    return show;
}
