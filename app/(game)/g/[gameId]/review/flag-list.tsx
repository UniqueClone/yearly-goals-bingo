export interface Flag {
    name: string;
    note: string | null;
}

/** Who flagged a goal as too easy, and what they said. */
export function FlagList({ flags }: { flags: Flag[] }) {
    if (flags.length === 0) return null;
    return (
        <div className="flex flex-col text-sm break-words text-ink-muted">
            <p>Flagged by {new Intl.ListFormat("en-GB").format(flags.map((f) => f.name))}</p>
            {flags.map((f, i) => f.note && <p key={i}>{`${f.name}: “${f.note}”`}</p>)}
        </div>
    );
}
