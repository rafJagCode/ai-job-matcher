import { expect, it } from "vitest";
import { POST as analyze } from "@/app/api/analyze/route";
import { POST as analyzeStatus } from "@/app/api/analyze/status/route";
import { POST as decide } from "@/app/api/decide/route";
import { POST as decideStatus } from "@/app/api/decide/status/route";

it.each([
  ["/api/analyze", analyze, "userPrompt", { offerKey: "justjoin:first" }],
  [
    "/api/analyze/status",
    analyzeStatus,
    "userPrompt",
    { offerKeys: ["justjoin:first"] },
  ],
  ["/api/decide", decide, "decisionPrompt", { offerKey: "justjoin:first" }],
  [
    "/api/decide/status",
    decideStatus,
    "decisionPrompt",
    { offerKeys: ["justjoin:first"] },
  ],
] as const)(
  "returns field-specific 400 errors from %s",
  async (path, handler, prompt, offer) => {
    const response = await handler(
      new Request(`http://localhost${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...offer,
          modelId: "",
          [prompt]: "a".repeat(16_001),
        }),
      }),
    );
    expect(response.status).toBe(400);
    const body: unknown = await response.json();
    expect(body).toMatchObject({
      code: "INVALID_REQUEST",
      error: expect.stringMatching(
        new RegExp(`${prompt}: [^;]*16000[^;]*; modelId: `),
      ),
    });
  },
);
