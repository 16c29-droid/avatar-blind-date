import { describe, expect, it } from "vitest";

import { dateOutcome } from "@/lib/dating";

describe("O/X decision", () => {
  it("is a match only when both choose O", () => {
    expect(dateOutcome("o", "o")).toBe("matched");
  });

  it("ends the date when either person chooses X", () => {
    expect(dateOutcome("x", "o")).toBe("ended");
    expect(dateOutcome("o", "x")).toBe("ended");
    expect(dateOutcome("x", null)).toBe("ended");
    expect(dateOutcome("x", "x")).toBe("ended");
  });

  it("stays undecided until both have answered", () => {
    expect(dateOutcome("o", null)).toBe("pending");
    expect(dateOutcome(null, null)).toBe("pending");
  });
});
