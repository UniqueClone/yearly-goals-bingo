/** Error codes raised by bingo RPCs (see DECISIONS.md, "Errors"). */
export const RPC_ERROR_CODES = [
    "wrong_phase",
    "not_member",
    "not_host",
    "limit_reached",
    "not_allowed",
    "not_found",
    "invalid_input",
    "not_signed_in",
] as const;

export type RpcErrorCode = (typeof RPC_ERROR_CODES)[number];

const FALLBACK: Record<RpcErrorCode, string> = {
    wrong_phase: "That isn't possible at this stage of the game.",
    not_member: "You're not in this game.",
    not_host: "Only the host can do that.",
    limit_reached: "You've hit a limit for this game.",
    not_allowed: "That isn't allowed right now.",
    not_found: "We couldn't find that.",
    invalid_input: "Something in that doesn't look right.",
    not_signed_in: "Please sign in again.",
};

interface ErrorLike {
    message?: string;
    details?: string | null;
    code?: string;
}

export function rpcErrorCode(error: ErrorLike | null | undefined): RpcErrorCode | null {
    const code = error?.message as RpcErrorCode | undefined;
    return code && (RPC_ERROR_CODES as readonly string[]).includes(code) ? code : null;
}

/** A message safe to show to players. */
export function friendlyError(error: ErrorLike | null | undefined): string {
    const code = rpcErrorCode(error);
    if (code) {
        // RPCs put human-readable text in `detail`; it equals the code when absent.
        return error?.details && error.details !== code ? error.details : FALLBACK[code];
    }
    if (error?.code === "42501") return FALLBACK.not_allowed;
    return "Something went wrong. Please try again.";
}
