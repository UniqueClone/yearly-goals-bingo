import { cn } from "@/lib/cn";

const palette = ["#f4a261", "#82dfc0", "#a5b4fc", "#f9a8d4", "#fcd34d", "#93c5fd", "#c4b5fd", "#86efac"];

function hash(text: string): number {
    let h = 0;
    for (const ch of text) h = (h * 31 + ch.codePointAt(0)!) | 0;
    return Math.abs(h);
}

function initials(name: string, max: 1 | 2): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
    return letters.slice(0, max).toUpperCase();
}

const sizes = { sm: "size-7 text-xs", md: "size-10 text-sm", lg: "size-14 text-lg" };

export interface AvatarProps {
    name: string;
    src?: string | null;
    size?: keyof typeof sizes;
    className?: string;
}

export function Avatar({ name, src, size = "md", className }: AvatarProps) {
    const classes = cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold",
        "text-[#1c1b1a] ring-2 ring-surface",
        sizes[size],
        className,
    );
    if (src) {
        // eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs
        return <img src={src} alt={name} className={cn(classes, "object-cover")} />;
    }
    return (
        <span role="img" aria-label={name} className={classes} style={{ background: palette[hash(name) % palette.length] }}>
            {initials(name, size === "sm" ? 1 : 2)}
        </span>
    );
}

export function AvatarStack({
    people,
    max = 5,
    size = "sm",
}: {
    people: Array<{ name: string; src?: string | null }>;
    max?: number;
    size?: AvatarProps["size"];
}) {
    const shown = people.slice(0, max);
    const extra = people.length - shown.length;
    return (
        <div className="flex items-center -space-x-1.5" aria-label={people.map((p) => p.name).join(", ")}>
            {shown.map((p, i) => (
                <Avatar key={`${p.name}-${i}`} name={p.name} src={p.src} size={size} />
            ))}
            {extra > 0 && (
                <span
                    className={cn(
                        "inline-flex items-center justify-center rounded-full bg-surface-2 text-xs font-semibold ring-2 ring-surface",
                        sizes[size],
                    )}
                >
                    +{extra}
                </span>
            )}
        </div>
    );
}
