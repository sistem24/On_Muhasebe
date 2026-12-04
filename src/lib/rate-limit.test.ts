import { beforeEach, describe, expect, it } from "vitest";

import { checkRateLimit, resetRateLimits } from "./rate-limit";

const rule = { name: "test", limit: 2, windowMs: 1000 };

describe("checkRateLimit", () => {
  beforeEach(() => resetRateLimits());

  it("pencere dolunca reddeder, süre geçince yeniden izin verir", () => {
    expect(checkRateLimit(rule, "u1", 0).allowed).toBe(true);
    expect(checkRateLimit(rule, "u1", 100).allowed).toBe(true);
    const blocked = checkRateLimit(rule, "u1", 200);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(1);
    expect(checkRateLimit(rule, "u2", 200).allowed).toBe(true);
    expect(checkRateLimit(rule, "u1", 1001).allowed).toBe(true);
  });
});
