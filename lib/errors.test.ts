import { describe, expect, it } from "vitest";
import { friendlyError, rpcErrorCode } from "./errors";

describe("friendlyError", () => {
    it("uses the RPC detail text when present", () => {
        const error = { code: "P0001", message: "wrong_phase", details: "This game has started." };
        expect(rpcErrorCode(error)).toBe("wrong_phase");
        expect(friendlyError(error)).toBe("This game has started.");
    });
    it("falls back to copy per code", () => {
        expect(friendlyError({ message: "not_host", details: "not_host" })).toBe("Only the host can do that.");
    });
    it("hides unknown errors", () => {
        expect(friendlyError({ message: "duplicate key value violates unique constraint" })).toMatch(/went wrong/);
    });
});
