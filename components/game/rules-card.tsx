import { Card } from "@/components/ui";
import { describeRules, type RuleSummaryInput } from "@/lib/game";

function RuleList({ rules }: { rules: RuleSummaryInput }) {
    return (
        <ul className="flex flex-col gap-2">
            {describeRules(rules).map((line) => (
                <li key={line.key} className="flex gap-3">
                    <span aria-hidden className="w-6 shrink-0 text-center">
                        {line.icon}
                    </span>
                    <span>{line.text}</span>
                </li>
            ))}
        </ul>
    );
}

/**
 * The game's rules in plain language. Shown open before goal writing starts
 * so players know what they're signing up for, and folded away afterwards.
 */
export function RulesCard({ rules, open }: { rules: RuleSummaryInput; open: boolean }) {
    if (open) {
        return (
            <Card className="flex flex-col gap-3">
                <h2 className="font-display text-lg font-semibold">
                    How this game works
                </h2>
                <RuleList rules={rules} />
            </Card>
        );
    }
    return (
        <details className="rounded-lg border border-border bg-surface p-4">
            <summary className="min-h-11 cursor-pointer content-center font-display text-lg font-semibold">
                How this game works
            </summary>
            <div className="mt-2">
                <RuleList rules={rules} />
            </div>
        </details>
    );
}
