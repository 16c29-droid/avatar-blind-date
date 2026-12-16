import { describe, expect, it } from "vitest";

import { decodeExpr, encodeExpr, exprFromFace } from "@/lib/expression";

describe("expression data", () => {
  it("closes the avatar eye when the real eye blinks and opens the mouth with the jaw", () => {
    const expr = exprFromFace(
      [
        { categoryName: "eyeBlinkLeft", score: 0.7 },
        { categoryName: "eyeBlinkRight", score: 0.05 },
        { categoryName: "jawOpen", score: 0.6 },
      ],
      undefined,
    );
    expect(expr.blinkL).toBe(1);
    expect(expr.blinkR).toBe(0);
    expect(expr.mouth).toBe(1);
  });

  it("survives the trip to the partner and rejects anything that is not seven numbers", () => {
    const sent = { blinkL: 1, blinkR: 0, mouth: 0.5, smile: 0.25, yaw: -0.4, pitch: 0.3, roll: 12 };
    expect(decodeExpr(encodeExpr(sent))).toEqual(sent);
    expect(decodeExpr([1, 2, 3])).toBeNull();
    expect(decodeExpr([0, 0, 0, 0, 0, 0, "x"])).toBeNull();
    expect(decodeExpr({ v: 1 })).toBeNull();
  });
});
