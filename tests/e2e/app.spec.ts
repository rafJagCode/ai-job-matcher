import { expect, test } from "@playwright/test";
import {
  DEFAULT_OPENROUTER_MODEL_ID,
  DEFAULT_USER_PROMPT,
} from "../../src/features/analysis/constants";
import type { OfferAnalysis } from "../../src/features/analysis/types";

const netguruKey =
  "justjoin:netguru-senior-fullstack-engineer-node-js-python-typescript---freelance-poznan-javascript";
const dataScientistKey =
  "justjoin:sii-senior-data-scientist---adtech-healthcare-f-m-x--wroclaw-ai";

test("loads the Demo workspace with initial scores and analytics", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.getByText("AI Job Matcher", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Demo Mode" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.getByText("Demo environment", { exact: true }),
  ).toBeVisible();

  const navigation = page.getByRole("navigation", { name: "Main" });
  await expect(
    navigation.getByRole("link", { name: "Offers" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    navigation.getByRole("link", { name: "Analysis 0" }),
  ).toHaveAttribute("href", "/analysis");
  await expect(
    page.getByRole("link", { name: "Go to analysis →" }),
  ).toHaveAttribute("href", "/analysis");

  const analytics = page.getByRole("region", { name: "Analytics overview" });
  await expect(analytics.getByText("Total filtered")).toBeVisible();
  await expect(analytics.getByText("Analyzed", { exact: true })).toBeVisible();
  await expect(analytics.getByText("Avg. match score")).toBeVisible();
  await expect(analytics.getByText("42 /100", { exact: true })).toBeVisible();
  await expect(analytics.getByText("Strong matches")).toBeVisible();
  await expect(analytics.getByText("Score distribution")).toBeVisible();

  const table = page.getByRole("table", { name: "Job offers" });
  await expect(table.getByRole("cell", { name: "58 / 100" })).toBeVisible();
  await expect(table.getByText("Not analyzed")).toHaveCount(4);
  const toggle = table
    .getByRole("row", { name: /Senior Fullstack Engineer/ })
    .getByRole("button", { name: /to analysis queue$/ });
  await expect(toggle).toHaveText("Add");
  await toggle.click();
  await expect(toggle).toHaveText("Added");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(
    navigation.getByRole("link", { name: "Analysis 1" }),
  ).toBeVisible();
});

test("switches between Demo and Live with Tab and Enter", async ({ page }) => {
  await page.route("**/api/analyze/status", (route) =>
    route.fulfill({ json: { cached: {}, uncachedKeys: [] } }),
  );
  await page.goto("/");
  const demo = page.getByRole("button", { name: "Demo Mode" });
  const live = page.getByRole("button", { name: "Live (BYOK)" });

  await expect(demo).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Tab");
  await expect(demo).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(live).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(live).toHaveAttribute("aria-pressed", "true");
  await expect(demo).toHaveAttribute("aria-pressed", "false");

  await page.keyboard.press("Shift+Tab");
  await expect(demo).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(demo).toHaveAttribute("aria-pressed", "true");
  await expect(live).toHaveAttribute("aria-pressed", "false");
});

test("restores work mode filters with Back and keeps search typing in one entry", async ({
  page,
}) => {
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search job offers" });
  const table = page.getByRole("table", { name: "Job offers" });
  const netguru = table.getByRole("row", { name: /Senior Fullstack Engineer/ });
  const hybrid = table.getByRole("row", { name: /Fullstack Developer/ });

  await expect(table).toBeVisible();
  const initialHistoryLength = await page.evaluate(() => history.length);
  await search.fill("P");
  await expect(page).toHaveURL((url) => url.searchParams.get("search") === "P");
  await search.fill("Python");
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("search") === "Python",
  );
  await expect(netguru).toBeVisible();
  await expect(hybrid).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(3);
  expect(await page.evaluate(() => history.length)).toBe(initialHistoryLength);

  await page.getByRole("button", { name: "Work mode", exact: true }).click();
  await page.getByRole("checkbox", { name: "Remote", exact: true }).click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("workModes") === "remote",
  );
  await expect(hybrid).toHaveCount(0);

  await page.reload();
  await expect(search).toHaveValue("Python");
  await expect(netguru).toBeVisible();
  await expect(hybrid).toHaveCount(0);
  await page.getByRole("button", { name: /^Work mode/ }).click();
  await expect(
    page.getByRole("checkbox", { name: "Remote", exact: true }),
  ).toBeChecked();

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).toHaveURL((url) => !url.search);

  await page.goBack();
  await expect(search).toHaveValue("Python");
  await expect(hybrid).toHaveCount(0);

  await page.goBack();
  await expect(search).toHaveValue("Python");
  await expect(hybrid).toBeVisible();
});

test("filters the queue locally and restores the selection with Back", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/offers")
      requests.push(request.url());
  });
  await page.goto("/");
  const filter = page.getByRole("group", { name: "Analysis queue" });
  const all = filter.getByRole("button", { name: "All" });
  const added = filter.getByRole("button", { name: "Added", exact: true });
  const notAdded = filter.getByRole("button", { name: "Not added" });
  const row = page.getByRole("row", { name: /Senior Fullstack Engineer/ });

  await expect(all).toHaveAttribute("aria-pressed", "true");
  await row.getByRole("button", { name: /to analysis queue$/ }).click();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL(/page=2/);
  const initialRequests = requests.length;

  await added.click();
  await expect(page).toHaveURL((url) => url.search === "?queueFilter=added");
  await expect(added).toHaveAttribute("aria-pressed", "true");
  await expect(row).toBeVisible();
  await notAdded.click();
  await expect(page).toHaveURL(
    (url) => url.search === "?queueFilter=not_added",
  );
  await expect(notAdded).toHaveAttribute("aria-pressed", "true");
  await expect(row).toHaveCount(0);

  expect(requests).toHaveLength(initialRequests);
  await page.reload();
  await expect(notAdded).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("table", { name: "Job offers" })).toBeVisible();
  await expect(row).toHaveCount(0);
  const requestsAfterReload = requests.length;

  await page.goBack();
  await expect(page).toHaveURL("/?queueFilter=added");
  await expect(added).toHaveAttribute("aria-pressed", "true");
  await expect(row).toBeVisible();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
  await all.click();
  await expect(page).toHaveURL("/");
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(7);
  expect(requests).toHaveLength(requestsAfterReload);
});

test("opens an offer from a paginated row and restores the drawer from its URL", async ({
  page,
}) => {
  await page.goto("/");
  const table = page.getByRole("table", { name: "Job offers" });
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("page") === "2");
  const row = table.getByRole("row", { name: /Senior Data Scientist/ });
  await row.click();

  const drawer = page.getByRole("dialog", { name: /Senior Data Scientist/ });
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("offer") === dataScientistKey,
  );
  await expect(
    drawer.getByRole("heading", { name: "Job description" }),
  ).toBeVisible();

  await page.goBack();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(
    (url) =>
      !url.searchParams.has("offer") && url.searchParams.get("page") === "2",
  );
  await expect(row).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL((url) => !url.search);
  await expect(
    page.getByRole("button", { name: "Previous page" }),
  ).toBeDisabled();
  await expect(row).toHaveCount(0);
  await page.goForward();
  await page.goForward();
  await expect(drawer).toBeVisible();

  await page.reload();
  await expect(drawer).toBeVisible();
  await drawer
    .getByRole("button", { name: "Add to analysis", exact: true })
    .click();
  await page.reload();
  await expect(
    drawer.getByRole("button", { name: "In analysis" }),
  ).toBeVisible();
  await drawer.getByRole("button", { name: "Analyze offer" }).first().click();
  await expect(drawer.getByText("17 / 100", { exact: true })).toBeVisible();
  await expect(
    drawer.getByRole("link", { name: "Go to analysis →" }),
  ).toHaveAttribute("href", "/analysis");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(
    (url) =>
      !url.searchParams.has("offer") && url.searchParams.get("page") === "2",
  );
  await expect(row.getByRole("cell", { name: "17 / 100" })).toBeVisible();
  await expect(
    row.getByRole("button", { name: /to analysis queue$/ }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.goBack();
  await expect(drawer).toBeVisible();
});

test("keeps Demo scores in Analysis until cleared and restores the filtered offers page", async ({
  page,
}) => {
  await page.goto("/?search=Developer&pageSize=2");
  const offers = page.getByRole("table", { name: "Job offers" });
  const java = /Senior Java Back-End Developer/;
  const data = /Data Platform Developer/;
  const javaRow = offers.getByRole("row", { name: java });
  await expect(javaRow.getByText("Not analyzed")).toBeVisible();
  await javaRow.getByRole("button", { name: /^Add / }).click();
  await page.getByRole("button", { name: "Add filtered to analysis" }).click();
  await expect(
    page.getByText("Added 1 unanalyzed offer to analysis (1 already analyzed)"),
  ).toBeVisible();

  await page.reload();
  await expect(javaRow.getByRole("button", { name: /^Added / })).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL(/page=2/);
  const filteredPage = page.url();
  const dataRow = offers.getByRole("row", { name: data });
  await expect(dataRow.getByRole("button", { name: /^Added / })).toBeVisible();
  await page.getByRole("link", { name: "Go to analysis →" }).click();
  await expect(page).toHaveURL("/analysis");
  await expect(page.getByRole("link", { name: "Analysis 2" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const shortlist = page.getByRole("table", { name: "Queued offers" });
  await expect(shortlist.getByText("Pending")).toHaveCount(2);
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(
    shortlist
      .getByRole("row", { name: java })
      .getByRole("cell", { name: "32 / 100" }),
  ).toBeVisible();
  await expect(
    shortlist
      .getByRole("row", { name: data })
      .getByRole("cell", { name: "25 / 100" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear completed" }).click();
  await expect(page.getByText("No offers added for analysis")).toBeVisible();

  await page.getByRole("link", { name: "Offers", exact: true }).click();
  await expect(page).toHaveURL(filteredPage);
  await expect(page.getByRole("searchbox")).toHaveValue("Developer");
  await expect(dataRow.getByRole("cell", { name: "25 / 100" })).toBeVisible();
  await expect(dataRow.getByRole("button", { name: /^Add / })).toBeVisible();
  const scoreColumn = offers.getByRole("columnheader", { name: "Match score" });
  await scoreColumn.getByRole("button", { name: "Match score" }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get("sortBy") === "matchScore" &&
      !url.searchParams.has("page"),
  );
  await expect(scoreColumn).toHaveAttribute("aria-sort", "descending");
  await expect(javaRow.getByRole("cell", { name: "32 / 100" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(
    (url) =>
      !url.searchParams.has("sortBy") && url.searchParams.get("page") === "2",
  );
});

test("Clear completed keeps pending offers and Back to offers restores the search", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("Developer");
  await expect(page).toHaveURL("/?search=Developer");
  const offers = page.getByRole("table", { name: "Job offers" });
  await expect(offers.getByRole("row")).toHaveCount(4);
  const pending = /Senior Java Back-End Developer/;
  const completed = /Fullstack Developer/;
  for (const name of [pending, completed]) {
    await offers
      .getByRole("row", { name })
      .getByRole("button", { name: /^Add / })
      .click();
  }
  await page.getByRole("link", { name: "Analysis 2" }).click();
  await expect(page).toHaveURL("/analysis");
  const shortlist = page.getByRole("table", { name: "Queued offers" });
  await expect(
    shortlist.getByRole("row", { name: completed }).getByText(/\/ 100/),
  ).toBeVisible();
  await shortlist
    .getByRole("row", { name: pending })
    .getByRole("button", { name: "Details" })
    .click();
  const drawer = page.getByRole("dialog", { name: pending });
  await expect(
    drawer.getByRole("button", { name: "In analysis" }),
  ).toBeVisible();
  await expect(
    drawer.getByRole("link", { name: "Go to analysis →" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Clear completed" }).click();
  await expect(shortlist.getByRole("row", { name: completed })).toHaveCount(0);
  await expect(
    shortlist.getByRole("row", { name: pending }).getByText("Pending"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to offers" }).click();
  await expect(page).toHaveURL("/?search=Developer");
  await expect(
    offers
      .getByRole("row", { name: pending })
      .getByRole("button", { name: /^Added / }),
  ).toBeVisible();
});

test("isolates Demo scores from Live mode and keeps the BYOK key in memory", async ({
  page,
}) => {
  await page.route("**/api/analyze/status", (route) =>
    route.fulfill({ json: { cached: {}, uncachedKeys: [] } }),
  );
  await page.goto("/");
  const table = page.getByRole("table", { name: "Job offers" });
  const analytics = page.getByRole("region", { name: "Analytics overview" });
  const netguru = table.getByRole("row", { name: /Senior Fullstack Engineer/ });
  await expect(netguru.getByRole("cell", { name: "58 / 100" })).toBeVisible();

  await page.getByText("Live (BYOK)", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Live (BYOK)" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Live (BYOK) environment")).toBeVisible();
  await expect(table.getByText("Not analyzed")).toHaveCount(6);
  await expect(analytics.getByText("42 /100", { exact: true })).toHaveCount(0);
  await netguru
    .getByRole("button", { name: /^Senior Fullstack Engineer/ })
    .click();
  const offerDrawer = page.getByRole("dialog", {
    name: /Senior Fullstack Engineer/,
  });
  await expect(offerDrawer.getByText("Not analyzed")).toBeVisible();
  await offerDrawer.getByRole("button", { name: "Close", exact: true }).click();

  await page
    .getByRole("button", { name: "Configure AI & Key (No key)" })
    .click();
  const keyDialog = page.getByRole("dialog", { name: "Configure AI & Key" });
  await keyDialog
    .getByLabel("OpenRouter API key", { exact: true })
    .fill("sk-or-v1-e2e-dummy");
  await keyDialog.getByRole("button", { name: "Save configuration" }).click();
  await expect(
    page.getByRole("button", { name: "Configure AI & Key (Key set)" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => ({
      queue: JSON.parse(localStorage.getItem("ai-job-matcher-queue") ?? "null"),
      storageKeys: Object.keys(localStorage),
      sessionStorage: sessionStorage.length,
    })),
  ).toEqual({
    queue: { state: { queuedKeys: [] }, version: 0 },
    storageKeys: ["ai-job-matcher-queue"],
    sessionStorage: 0,
  });

  await page.getByText("Demo Mode", { exact: true }).click();
  await expect(netguru.getByRole("cell", { name: "58 / 100" })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Configure AI & Key (No key)" }),
  ).toBeVisible();
});

test("loads cached Live scores into the table, analytics, and offer drawer without a key or queue", async ({
  page,
}) => {
  const cached: OfferAnalysis = {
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
    cached: true,
    analyzedAt: "2026-01-01T12:00:00Z",
  };
  await page.route("**/api/analyze/status", (route) =>
    route.fulfill({
      json: { cached: { [netguruKey]: cached }, uncachedKeys: [] },
    }),
  );
  await page.goto("/");
  const netguru = page.getByRole("row", { name: /Senior Fullstack Engineer/ });
  await expect(netguru.getByRole("cell", { name: "58 / 100" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Configure AI & Key (No key)" }),
  ).toBeVisible();

  const statusRequest = page.waitForRequest("**/api/analyze/status");
  await page.getByRole("button", { name: "Live (BYOK)" }).click();
  const request = await statusRequest;
  expect(request.method()).toBe("POST");
  expect(request.headers()).not.toHaveProperty("x-openrouter-api-key");
  expect(request.postDataJSON()).toEqual({
    offerKeys: expect.arrayContaining([netguruKey, dataScientistKey]),
    modelId: DEFAULT_OPENROUTER_MODEL_ID,
    userPrompt: DEFAULT_USER_PROMPT,
  });
  await expect(netguru.getByRole("cell", { name: "91 / 100" })).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Analytics overview" })
      .getByText("91 /100", { exact: true }),
  ).toBeVisible();

  await netguru
    .getByRole("button", { name: /^Senior Fullstack Engineer/ })
    .click();
  const drawer = page.getByRole("dialog", {
    name: /Senior Fullstack Engineer/,
  });
  await expect(drawer.getByText(cached.result.reasoning)).toBeVisible();
  await expect(
    drawer.getByRole("button", { name: "Add to analysis", exact: true }),
  ).toBeVisible();
});
