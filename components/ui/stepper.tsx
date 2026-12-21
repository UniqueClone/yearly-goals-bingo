import { cn } from "@/lib/cn";

export interface Step {
    key: string;
    label: string;
}

/** Horizontal progress through ordered steps; `current` is the active key. */
export function Stepper({ steps, current }: { steps: Step[]; current: string }) {
    const currentIndex = steps.findIndex((s) => s.key === current);
    return (
        <ol className="flex w-full items-start gap-1" aria-label="Game progress">
            {steps.map((step, i) => {
                const state = i < currentIndex ? "done" : i === currentIndex ? "current" : "todo";
                return (
                    <li
                        key={step.key}
                        className="flex flex-1 flex-col items-center gap-1 text-center"
                        aria-current={state === "current" ? "step" : undefined}
                    >
                        <span
                            className={cn(
                                "h-1.5 w-full rounded-full",
                                state === "done" && "bg-primary",
                                state === "current" && "bg-accent",
                                state === "todo" && "bg-surface-2",
                            )}
                        />
                        <span
                            className={cn(
                                "text-[0.6875rem] leading-tight",
                                state === "current" ? "font-semibold text-ink" : "text-ink-muted",
                            )}
                        >
                            {step.label}
                            {state === "done" && <span className="sr-only"> (done)</span>}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}
