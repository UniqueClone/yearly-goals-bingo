"use client";

import { Dialog as RadixDialog } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface OverlayProps {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    trigger?: ReactNode;
    title: ReactNode;
    description?: ReactNode;
    children?: ReactNode;
}

function CloseX() {
    return (
        <RadixDialog.Close
            aria-label="Close"
            className="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-full text-ink-muted hover:bg-surface-2"
        >
            <span aria-hidden className="text-xl leading-none">×</span>
        </RadixDialog.Close>
    );
}

/** Centred modal dialog. */
export function Dialog({ open, onOpenChange, trigger, title, description, children }: OverlayProps) {
    return (
        <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
            {trigger && <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>}
            <RadixDialog.Portal>
                <RadixDialog.Overlay className="fixed inset-0 z-40 animate-fade-in bg-overlay" />
                <RadixDialog.Content
                    className={cn(
                        "fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2",
                        "animate-pop rounded-lg bg-surface p-5 shadow-card",
                    )}
                >
                    <RadixDialog.Title className="pr-10 font-display text-xl font-semibold">{title}</RadixDialog.Title>
                    {description ? (
                        <RadixDialog.Description className="mt-1 text-ink-muted">{description}</RadixDialog.Description>
                    ) : (
                        <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
                    )}
                    <div className="mt-4">{children}</div>
                    <CloseX />
                </RadixDialog.Content>
            </RadixDialog.Portal>
        </RadixDialog.Root>
    );
}

/** Bottom sheet for mobile detail views (goal details, mark done). */
export function Sheet({ open, onOpenChange, trigger, title, description, children }: OverlayProps) {
    return (
        <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
            {trigger && <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>}
            <RadixDialog.Portal>
                <RadixDialog.Overlay className="fixed inset-0 z-40 animate-fade-in bg-overlay" />
                <RadixDialog.Content
                    className={cn(
                        "fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto",
                        "animate-slide-up rounded-t-lg bg-surface px-5 pt-3 shadow-card",
                        "pb-[max(1.25rem,env(safe-area-inset-bottom))]",
                    )}
                >
                    <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-border" />
                    <RadixDialog.Title className="pr-10 font-display text-xl font-semibold">{title}</RadixDialog.Title>
                    {description ? (
                        <RadixDialog.Description className="mt-1 text-ink-muted">{description}</RadixDialog.Description>
                    ) : (
                        <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
                    )}
                    <div className="mt-4">{children}</div>
                    <CloseX />
                </RadixDialog.Content>
            </RadixDialog.Portal>
        </RadixDialog.Root>
    );
}
