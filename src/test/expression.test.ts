import { describe, expect, it } from "vitest";

import { decodeExpr, encodeExpr, exprFromFace, EXPR_LENGTH } from "@/lib/expression";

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

  it("raises the brows when the real brows go up and lowers them on a frown", () => {
    const up = exprFromFace([{ categoryName: "browInnerUp", score: 0.8 }], undefined);
    const down = exprFromFace(
      [
        { categoryName: "browDownLeft", score: 0.5 },
        { categoryName: "browDownRight", score: 0.5 },
      ],
      undefined,
    );
    expect(up.brow).toBe(1);
    expect(down.brow).toBe(-1);
  });

  it("survives the trip to the partner and rejects anything that is not the expression numbers", () => {
    const sent = {
      blinkL: 1,
      blinkR: 0,
      mouth: 0.5,
      smile: 0.25,
      brow: -0.5,
      lookX: 0.2,
      lookY: -0.1,
      yaw: -0.4,
      pitch: 0.3,
      roll: 12,
      fx: 0.42,
      fy: 0.5,
      fs: 0.35,
    };
    expect(decodeExpr(encodeExpr(sent))).toEqual(sent);
    expect(decodeExpr([1, 2, 3])).toBeNull();
    expect(decodeExpr(Array.from({ length: EXPR_LENGTH }, (_, i) => (i === 3 ? "x" : 0)))).toBeNull();
    expect(decodeExpr({ v: 1 })).toBeNull();
  });
});
