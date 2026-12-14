import { expect, test } from "@playwright/test";
import {
  DEFAULT_DECISION_MODEL_ID,
  DEFAULT_DECISION_PROMPT,
  DEFAULT_OPENROUTER_MODEL_ID,
  DEFAULT_USER_PROMPT,
} from "../../src/features/analysis/constants";
import {
  AnalyzeStatusRequestSchema,
  DecideStatusRequestSchema,
} from "../../src/features/analysis/schemas";
import type {
  OfferAnalysis,
  OfferDecision,
  OpenRouterModelsResponse,
} from "../../src/features/analysis/types";
import offers from "../../src/mocks/offers.json" with { type: "json" };

const netguruOffer = offers.find(({ company }) => company === "Netguru");
if (!netguruOffer) throw new Error("Missing the Netguru offer fixture.");

const netguruKey = `${netguruOffer.source}:${netguruOffer.externalId}`;
const netguru = /Senior Fullstack Engineer/;
const hybrid = /Fullstack Developer \(Python \+ React\)/;
const java = /Senior Java Back-End Developer/;
const dataPlatform = /Data Platform Developer/;
const goToAnalysis = "Go to analysis →";

const analysisModel = {
  id: "test/analysis-lite",
  name: "Test Analysis Lite",
  description: null,
  pricingPrompt: null,
  pricingCompletion: null,
};
const decisionModel = {
  id: "test/decision-lite",
  name: "Test Decision Lite",
  description: null,
  pricingPrompt: null,
  pricingCompletion: null,
};
const modelCatalog: OpenRouterModelsResponse = {
  analysisModels: [analysisModel],
  decisionModels: [decisionModel],
  isFallback: false,
};

const cachedAnalysis: OfferAnalysis = {
  offerKey: netguruKey,
  result: {
    matchScore: 91,
    reasoning: "Strong alignment with TypeScript and backend tooling.",
    strengths: [],
    gaps: [],
    uncertainties: [],
  },
  mode: "live",
  modelId: DEFAULT_OPENROUTER_MODEL_ID,
  userPrompt: DEFAULT_USER_PROMPT,
  cached: true,
  analyzedAt: "2026-01-01T12:00:00Z",
};

const cachedDecision: OfferDecision = {
  offerKey: netguruKey,
  decision: "pass",
  probability: 0.96,
  mode: "live",
  modelId: DEFAULT_DECISION_MODEL_ID,
  decisionPrompt: DEFAULT_DECISION_PROMPT,
  cached: true,
  decidedAt: "2026-01-01T12:00:00Z",
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/models", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: modelCatalog })
      : route.abort(),
  );
  // Live model execution is outside these flows and must never reach OpenRouter.
  await page.route(/\/api\/(analyze|decide)$/, (route) => route.abort());
});

test("loads the Demo dashboard and keeps analytics global when filtering offers", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.getByText("AI Job Matcher", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Demo Mode" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  const navigation = page.getByRole("navigation", { name: "Main" });
  await expect(
    navigation.getByRole("link", { name: "Offers" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    navigation.getByRole("link", { name: "Analysis 0" }),
  ).toHaveAttribute("href", "/analysis");
  await expect(page.getByRole("link", { name: goToAnalysis })).toHaveAttribute(
    "href",
    "/analysis",
  );

  const table = page.getByRole("table", { name: "Job offers" });
  await expect(
    table.getByRole("columnheader", { name: "Screening" }),
  ).toBeVisible();
  await expect(
    table.getByRole("columnheader", { name: "Match score" }),
  ).toBeVisible();
  await expect(
    table.getByRole("button", { name: /^Add .* to analysis queue$/ }),
  ).toHaveCount(6);
  await expect(table.getByRole("cell", { name: "58 / 100" })).toBeVisible();

  const analytics = page.getByRole("region", { name: "Analytics overview" });
  const metrics = [
    ["Passed screening", "0"],
    ["Analyzed", "6"],
    ["Avg. match score", "42 /100"],
    ["Strong matches", "1"],
  ] as const;
  const expectGlobalMetrics = async () => {
    for (const [label, value] of metrics) {
      const card = analytics.locator('[data-slot="card"]').filter({
        has: page.getByRole("heading", { name: label, exact: true }),
      });
      await expect(card.getByText(value, { exact: true })).toBeVisible();
    }
  };

  await expectGlobalMetrics();
  await page
    .getByRole("searchbox", { name: "Search job offers" })
    .fill("Worldline");
  await expect(table.locator("tbody").getByRole("row")).toHaveCount(1);
  await expect(table.getByRole("row", { name: java })).toBeVisible();
  await expectGlobalMetrics();
});

test("restores the search and work-mode filter on reload and follows browser history", async ({
  page,
}) => {
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search job offers" });
  const table = page.getByRole("table", { name: "Job offers" });
  const remoteRow = table.getByRole("row", { name: netguru });
  const hybridRow = table.getByRole("row", { name: hybrid });
  const workMode = page.getByRole("button", { name: /^Work mode/ });
  const remote = page.getByRole("checkbox", { name: "Remote", exact: true });

  await expect(table).toBeVisible();
  await search.fill("Python");
  await expect(page).toHaveURL("/?search=Python");
  await expect(remoteRow).toBeVisible();
  await expect(hybridRow).toBeVisible();

  await workMode.click();
  await remote.click();
  await expect(page).toHaveURL("/?search=Python&workModes=remote");
  await expect(hybridRow).toHaveCount(0);

  await page.reload();
  await expect(page).toHaveURL("/?search=Python&workModes=remote");
  await expect(search).toHaveValue("Python");
  await expect(remoteRow).toBeVisible();
  await expect(hybridRow).toHaveCount(0);
  await workMode.click();
  await expect(remote).toBeChecked();
  await page.keyboard.press("Escape");

  await page.goBack();
  await expect(page).toHaveURL("/?search=Python");
  await expect(search).toHaveValue("Python");
  await expect(remoteRow).toBeVisible();
  await expect(hybridRow).toBeVisible();
  await workMode.click();
  await expect(remote).not.toBeChecked();
});

test("screens filtered Demo offers and filters and sorts the Screening column", async ({
  page,
}) => {
  await page.goto("/?search=Python");
  const table = page.getByRole("table", { name: "Job offers" });
  const rows = table.locator("tbody").getByRole("row");
  const screening = table.getByRole("columnheader", { name: "Screening" });
  const columnIndex = await screening.evaluate(
    (header: HTMLTableCellElement) => header.cellIndex,
  );
  const decision = page.getByRole("group", { name: "Decision", exact: true });
  const all = decision.getByRole("button", { name: "All", exact: true });
  const passed = decision.getByRole("button", { name: "Passed", exact: true });
  const rejected = decision.getByRole("button", {
    name: "Rejected",
    exact: true,
  });
  const unscreened = decision.getByRole("button", {
    name: "Unscreened",
    exact: true,
  });
  const run = page.getByRole("button", { name: "Run decision filter" });

  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(rows).toHaveCount(2);
  await expect(
    rows.nth(0).getByRole("cell").nth(columnIndex),
  ).toHaveAccessibleName("Not screened");
  await run.click();
  await expect(rows.nth(0).getByRole("cell").nth(columnIndex)).toHaveText(
    "Reject · 34%",
  );
  await expect(rows.nth(1).getByRole("cell").nth(columnIndex)).toHaveText(
    "Pass · 83%",
  );
  await expect(run).toBeEnabled();

  await passed.click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("decisionFilter") === "passed",
  );
  await expect(rows).toHaveCount(1);
  await expect(
    table.getByRole("row", { name: hybrid }).getByRole("cell").nth(columnIndex),
  ).toHaveText("Pass · 83%");

  await rejected.click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("decisionFilter") === "rejected",
  );
  await expect(rows).toHaveCount(1);
  await expect(
    table
      .getByRole("row", { name: netguru })
      .getByRole("cell")
      .nth(columnIndex),
  ).toHaveText("Reject · 34%");
  const screeningMetric = page
    .getByRole("region", { name: "Analytics overview" })
    .locator('[data-slot="card"]')
    .filter({ has: page.getByRole("heading", { name: "Passed screening" }) });
  await expect(screeningMetric.getByText("1", { exact: true })).toBeVisible();
  await expect(screeningMetric.getByText("of 2 screened")).toBeVisible();

  await unscreened.click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("decisionFilter") === "unscreened",
  );
  await expect(
    page.getByRole("heading", { name: "No job offers" }),
  ).toBeVisible();
  await page.getByRole("searchbox", { name: "Search job offers" }).clear();
  await expect(rows).toHaveCount(6);
  await expect(
    table.getByRole("cell", { name: /(?:Pass|Reject) · \d+%/ }),
  ).toHaveCount(0);

  await all.click();
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(
    (url) => !url.searchParams.has("decisionFilter"),
  );
  await page.getByRole("combobox", { name: "Sort offers by" }).click();
  await page.getByRole("option", { name: "Screening score" }).click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("sortBy") === "screeningScore",
  );
  await expect(screening).toHaveAttribute("aria-sort", "descending");
  await expect(rows.nth(0).getByRole("cell").nth(columnIndex)).toHaveText(
    "Pass · 83%",
  );
  await expect(rows.nth(1).getByRole("cell").nth(columnIndex)).toHaveText(
    "Reject · 34%",
  );
  await expect(
    rows.nth(2).getByRole("cell").nth(columnIndex),
  ).toHaveAccessibleName("Not screened");
});

test("opens an analyzed offer by URL, displays the prompt, and copies the full description", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let clipboardText = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value: string) => {
          clipboardText = value;
        },
        readText: async () => clipboardText,
      },
    });
  });
  await page.goto("/");

  const row = page
    .getByRole("table", { name: "Job offers" })
    .getByRole("row", { name: netguru });
  await expect(row.getByRole("cell", { name: "58 / 100" })).toBeVisible();
  await row.click();
  const drawer = page.getByRole("dialog", { name: netguru });
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("offer") === netguruKey,
  );
  await expect(
    drawer.getByRole("heading", { name: "Job description" }),
  ).toBeVisible();
  await drawer.getByText("Run details", { exact: true }).click();
  await expect(
    drawer.getByText(DEFAULT_USER_PROMPT, { exact: true }),
  ).toBeVisible();
  await expect(drawer.getByText("Default prompt", { exact: true })).toHaveCount(
    0,
  );

  await drawer.getByRole("button", { name: "Copy details" }).click();
  await expect(page.getByText("Offer details copied.")).toBeVisible();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toContain(`Title: ${netguruOffer.title}`);
  const copiedDescription = clipboard.split("Job description:\n")[1] ?? "";
  expect(copiedDescription.replace(/\s+/g, " ").trim()).toBe(
    netguruOffer.description.replace(/\s+/g, " ").trim(),
  );

  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL((url) => !url.searchParams.has("offer"));
});

test("preserves the shortlist across routes and keeps completed scores until confirmed clear", async ({
  page,
}) => {
  await page.goto("/?search=Developer&pageSize=2");
  const offers = page.getByRole("table", { name: "Job offers" });
  const javaRow = offers.getByRole("row", { name: java });
  const dataRow = offers.getByRole("row", { name: dataPlatform });
  const navigation = page.getByRole("navigation", { name: "Main" });
  const analysisTab = navigation.getByRole("link", { name: "Analysis 2" });
  const clearPending = page.getByRole("button", { name: "Clear pending (2)" });

  await expect(javaRow.getByText("Not analyzed")).toBeVisible();
  await javaRow.getByRole("button", { name: /^Add / }).click();
  await page.getByRole("button", { name: "Add filtered to analysis" }).click();
  await expect(analysisTab).toBeVisible();
  await clearPending.click();
  const pendingDialog = page.getByRole("alertdialog", {
    name: "Clear pending offers?",
  });
  await expect(
    pendingDialog.getByText(/Remove 2 queued, unanalyzed offers/),
  ).toBeVisible();
  await pendingDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(pendingDialog).toBeHidden();
  await expect(clearPending).toBeVisible();

  await page.reload();
  await expect(
    javaRow.getByRole("button", { name: /^Added / }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(analysisTab).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("page") === "2");
  const filteredPage = page.url();
  await expect(
    dataRow.getByRole("button", { name: /^Added / }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("link", { name: goToAnalysis }).click();
  await expect(page).toHaveURL("/analysis");
  await expect(analysisTab).toHaveAttribute("aria-current", "page");
  const config = page.getByRole("region", { name: "Active AI Configuration" });
  const analysisId = config.getByText(DEFAULT_OPENROUTER_MODEL_ID, {
    exact: true,
  });
  const decisionId = config.getByText(DEFAULT_DECISION_MODEL_ID, {
    exact: true,
  });
  const prompt = config.getByText(DEFAULT_USER_PROMPT, { exact: true });
  for (const label of ["Analysis model", "Decision model", "Analysis prompt"]) {
    await expect(config.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(analysisId).toBeVisible();
  await expect(decisionId).toBeVisible();
  await expect(prompt).toBeVisible();
  const [analysisBox, decisionBox, promptBox] = await Promise.all([
    analysisId.boundingBox(),
    decisionId.boundingBox(),
    prompt.boundingBox(),
  ]);
  if (!analysisBox || !decisionBox || !promptBox)
    throw new Error("Missing configuration layout.");
  expect(promptBox.x).toBeCloseTo(analysisBox.x, 0);
  expect(promptBox.x + promptBox.width).toBeCloseTo(
    decisionBox.x + decisionBox.width,
    0,
  );

  const shortlist = page.getByRole("table", { name: "Queued offers" });
  await expect(shortlist.getByText("Pending", { exact: true })).toHaveCount(2);
  await page.getByRole("button", { name: "Run analysis" }).click();
  const scoredJava = shortlist.getByRole("row", { name: java });
  await expect(
    scoredJava.getByRole("cell", { name: /32 \/ 100/ }),
  ).toBeVisible();
  await expect(
    shortlist
      .getByRole("row", { name: dataPlatform })
      .getByRole("cell", { name: /25 \/ 100/ }),
  ).toBeVisible();
  await expect(analysisTab).toBeVisible();

  await scoredJava.getByRole("button", { name: "Show run details" }).click();
  const runDetails = page.getByRole("dialog", { name: "Run details" });
  await expect(
    runDetails.getByText("demo-simulated", { exact: true }),
  ).toBeVisible();
  await expect(
    runDetails.getByText(DEFAULT_USER_PROMPT, { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(runDetails).toBeHidden();

  await page.getByRole("button", { name: "Clear completed" }).click();
  const completedDialog = page.getByRole("alertdialog", {
    name: "Clear completed offers?",
  });
  await expect(
    completedDialog.getByText(/Remove 2 completed offers/),
  ).toBeVisible();
  await completedDialog
    .getByRole("button", { name: "Clear completed" })
    .click();
  await expect(completedDialog).toBeHidden();
  await expect(shortlist).toHaveCount(0);
  await expect(page.getByText("No offers added for analysis")).toBeVisible();

  const offersTab = navigation.getByRole("link", {
    name: "Offers",
    exact: true,
  });
  await offersTab.click();
  await expect(page).toHaveURL(filteredPage);
  await expect(offersTab).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("searchbox")).toHaveValue("Developer");
  await expect(dataRow.getByRole("cell", { name: "25 / 100" })).toBeVisible();
  await expect(dataRow.getByRole("button", { name: /^Add / })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.getByRole("button", { name: "Previous page" }).click();
  await expect(javaRow.getByRole("cell", { name: "32 / 100" })).toBeVisible();
});

test("switches to Live by keyboard, loads both caches without a key, and keeps BYOK in memory", async ({
  page,
}) => {
  await page.route(
    (url) =>
      url.pathname === "/api/offers" && url.searchParams.get("mode") === "live",
    async (route) => {
      const url = new URL(route.request().url());
      url.searchParams.set("mode", "demo");
      await route.fulfill({ response: await route.fetch({ url: url.href }) });
    },
  );
  await page.route("**/api/analyze/status", (route) => {
    if (route.request().method() !== "POST") return route.abort();
    const { offerKeys, modelId, userPrompt } = AnalyzeStatusRequestSchema.parse(
      route.request().postDataJSON(),
    );
    const cacheHit =
      modelId === cachedAnalysis.modelId &&
      userPrompt === cachedAnalysis.userPrompt &&
      offerKeys.includes(netguruKey);
    return route.fulfill({
      json: {
        cached: cacheHit ? { [netguruKey]: cachedAnalysis } : {},
        uncachedKeys: cacheHit
          ? offerKeys.filter((key) => key !== netguruKey)
          : offerKeys,
      },
    });
  });
  await page.route("**/api/decide/status", (route) => {
    if (route.request().method() !== "POST") return route.abort();
    const { offerKeys, modelId, decisionPrompt } =
      DecideStatusRequestSchema.parse(route.request().postDataJSON());
    const cacheHit =
      modelId === cachedDecision.modelId &&
      decisionPrompt === cachedDecision.decisionPrompt &&
      offerKeys.includes(netguruKey);
    return route.fulfill({
      json: {
        cached: cacheHit ? { [netguruKey]: cachedDecision } : {},
        uncachedKeys: cacheHit
          ? offerKeys.filter((key) => key !== netguruKey)
          : offerKeys,
      },
    });
  });

  await page.goto("/?search=Python");
  const table = page.getByRole("table", { name: "Job offers" });
  const netguruRow = table.getByRole("row", { name: netguru });
  const hybridRow = table.getByRole("row", { name: hybrid });
  await expect(
    netguruRow.getByRole("cell", { name: "58 / 100" }),
  ).toBeVisible();
  await expect(hybridRow.getByRole("cell", { name: "77 / 100" })).toBeVisible();
  const demo = page.getByRole("button", { name: "Demo Mode" });
  const live = page.getByRole("button", { name: "Live (BYOK)" });
  await page.keyboard.press("Tab");
  await expect(demo).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(live).toBeFocused();
  await hybridRow.getByRole("button", { name: /^Add / }).click();
  await expect(
    hybridRow.getByRole("button", { name: /^Added / }),
  ).toBeVisible();
  const analysisTab = page.getByRole("link", { name: /^Analysis/ });
  await expect(analysisTab).toHaveText(/1$/);
  await live.focus();

  const [analysisRequest, decisionRequest] = await Promise.all([
    page.waitForRequest("**/api/analyze/status"),
    page.waitForRequest("**/api/decide/status"),
    page.keyboard.press("Enter"),
  ]);
  await expect(live).toHaveAttribute("aria-pressed", "true");
  await expect(demo).toHaveAttribute("aria-pressed", "false");
  await expect(analysisTab).toHaveText(/0$/);
  await expect(hybridRow.getByRole("button", { name: /^Add / })).toBeVisible();

  for (const request of [analysisRequest, decisionRequest]) {
    expect(request.method()).toBe("POST");
    expect(await request.allHeaders()).not.toHaveProperty(
      "x-openrouter-api-key",
    );
    expect(request.postDataJSON()).toMatchObject({
      offerKeys: expect.arrayContaining([netguruKey]),
    });
  }
  expect(analysisRequest.postDataJSON()).toMatchObject({
    modelId: DEFAULT_OPENROUTER_MODEL_ID,
    userPrompt: DEFAULT_USER_PROMPT,
  });
  expect(decisionRequest.postDataJSON()).toMatchObject({
    modelId: DEFAULT_DECISION_MODEL_ID,
    decisionPrompt: DEFAULT_DECISION_PROMPT,
  });

  const screening = page.getByRole("region", { name: "AI Decision Filter" });
  const screeningWarning = screening
    .getByRole("status")
    .filter({ hasText: "API key required." });
  const runScreening = screening.getByRole("button", {
    name: "Run decision filter",
  });
  await expect(screeningWarning).toBeVisible();
  await expect(screeningWarning.locator("..")).toHaveClass(/bg-amber-/);
  await expect(runScreening).toBeDisabled();
  await expect(
    netguruRow.getByRole("cell", { name: "91 / 100" }),
  ).toBeVisible();
  await expect(
    netguruRow.getByRole("cell", { name: "Pass · 96%" }),
  ).toBeVisible();
  await expect(netguruRow.getByRole("cell", { name: "58 / 100" })).toHaveCount(
    0,
  );
  await expect(hybridRow.getByText("Not analyzed")).toBeVisible();

  await hybridRow.getByRole("button", { name: /^Add / }).click();
  await page.getByRole("link", { name: goToAnalysis }).click();
  await expect(page).toHaveURL("/analysis");
  const analysisWarning = page.getByText(
    "Live analysis requires an OpenRouter API key.",
  );
  const runAnalysis = page.getByRole("button", { name: "Run analysis" });
  await expect(analysisWarning).toBeVisible();
  await expect(runAnalysis).toBeDisabled();

  const configure = page.getByRole("button", {
    name: "Configure AI & Key (No key)",
  });
  await configure.click();
  const config = page.getByRole("dialog", { name: "Configure AI & Key" });
  for (const [label, query, model] of [
    ["Analysis", analysisModel.name, analysisModel],
    ["Decision", decisionModel.id, decisionModel],
  ] as const) {
    await config
      .getByRole("button", { name: new RegExp(`^${label} model`) })
      .click();
    const search = config.getByRole("combobox", {
      name: `Search ${label.toLowerCase()} models`,
    });
    await search.fill("no matching model");
    await expect(
      config.getByText("No models match your search."),
    ).toBeVisible();
    await search.fill(query);
    await config.getByRole("option", { name: new RegExp(model.name) }).click();
    await expect(
      config.getByRole("button", { name: `${label} model ${model.name}` }),
    ).toBeVisible();
  }

  await config
    .getByLabel("OpenRouter API key", { exact: true })
    .fill("sk-or-test-secret-123");
  await config.getByRole("button", { name: "Save configuration" }).click();
  await expect(config).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Configure AI & Key (Key set)" }),
  ).toBeVisible();
  await expect(analysisWarning).toHaveCount(0);
  await expect(runAnalysis).toBeEnabled();

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Offers", exact: true })
    .click();
  await expect(screeningWarning).toHaveCount(0);
  await expect(runScreening).toBeEnabled();

  const storage = await page.evaluate(() => ({
    sessionLength: sessionStorage.length,
    local: JSON.stringify(Object.entries(localStorage)),
  }));
  expect(storage.sessionLength).toBe(0);
  expect(storage.local).not.toMatch(/sk-or-|apiKey/i);

  await demo.click();
  await expect(
    netguruRow.getByRole("cell", { name: "58 / 100" }),
  ).toBeVisible();
  await expect(hybridRow.getByRole("cell", { name: "77 / 100" })).toBeVisible();
  await expect(
    hybridRow.getByRole("button", { name: /^Added / }),
  ).toBeVisible();
  await expect(table.getByRole("cell", { name: "Pass · 96%" })).toHaveCount(0);
  await page.reload();
  await expect(configure).toBeVisible();
});

test("keeps the mode switch and navigation aligned with no page overflow on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");

  const modes = page.getByRole("group", { name: "Analysis mode" });
  const navigation = page.getByRole("navigation", { name: "Main" });
  const offers = navigation.getByRole("link", { name: "Offers", exact: true });
  const analysis = navigation.getByRole("link", { name: "Analysis 0" });

  for (const [left, right] of [
    [
      modes.getByRole("button", { name: "Demo Mode" }),
      modes.getByRole("button", { name: "Live (BYOK)" }),
    ],
    [offers, analysis],
  ] as const) {
    await expect(left).toBeVisible();
    await expect(right).toBeVisible();
    const [leftBox, rightBox] = await Promise.all([
      left.boundingBox(),
      right.boundingBox(),
    ]);
    if (!leftBox || !rightBox)
      throw new Error("Missing mobile header controls.");
    expect(leftBox.width).toBeCloseTo(rightBox.width, 0);
    expect(leftBox.y).toBeCloseTo(rightBox.y, 0);
    expect(leftBox.x + leftBox.width).toBeLessThanOrEqual(rightBox.x);
    expect(rightBox.x + rightBox.width).toBeLessThanOrEqual(375);
  }

  const pageOverflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
  await expect(page.getByRole("list", { name: "Job offers" })).toBeVisible();
  expect(await pageOverflow()).toBeLessThanOrEqual(0);

  await analysis.click();
  await expect(page).toHaveURL("/analysis");
  await expect(analysis).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("No offers added for analysis")).toBeVisible();
  expect(await pageOverflow()).toBeLessThanOrEqual(0);
});
