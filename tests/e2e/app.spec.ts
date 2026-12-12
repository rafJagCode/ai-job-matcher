import { expect, test } from "@playwright/test";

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

test("opens an offer from a paginated row and restores the drawer from its URL", async ({
  page,
}) => {
  await page.goto("/");
  const table = page.getByRole("table", { name: "Job offers" });
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("page") === "2");
  const row = table.getByRole("row", { name: /Senior Data Scientist/ });
  await row.getByRole("button", { name: /Senior Data Scientist/ }).click();

  const drawer = page.getByRole("dialog", { name: /Senior Data Scientist/ });
  const offerKey =
    "justjoin:sii-senior-data-scientist---adtech-healthcare-f-m-x--wroclaw-ai";
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("offer") === offerKey,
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
  await page.goBack();
  await expect(page).toHaveURL((url) => !url.search);
  await page.goForward();
  await page.goForward();
  await expect(drawer).toBeVisible();

  await page.reload();
  await expect(drawer).toBeVisible();
  await drawer
    .getByRole("button", { name: "Add to queue", exact: true })
    .click();
  await page.reload();
  await expect(drawer.getByRole("button", { name: "In queue" })).toBeVisible();
  await drawer.getByRole("button", { name: "Analyze offer" }).first().click();
  await expect(drawer.getByText("17 / 100", { exact: true })).toBeVisible();
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(
    (url) =>
      !url.searchParams.has("offer") && url.searchParams.get("page") === "2",
  );
  await expect(row.getByRole("cell", { name: "17 / 100" })).toBeVisible();
  await expect(row.getByText("Queued", { exact: true })).toHaveCount(0);

  await page.goBack();
  await expect(drawer).toBeVisible();
});

test("queues unanalyzed offers across filtered pages and updates scores after the Demo batch", async ({
  page,
}) => {
  await page.goto("/?search=Developer&pageSize=2");
  const table = page.getByRole("table", { name: "Job offers" });
  const queue = page.getByRole("dialog", { name: "Analysis queue" });
  const javaRow = table.getByRole("row", {
    name: /Senior Java Back-End Developer/,
  });
  const selectVisible = table.getByRole("checkbox", {
    name: "Queue all offers on this page",
  });
  const javaCheckbox = javaRow.getByRole("checkbox", {
    name: /^Queue Senior Java/,
  });

  await expect(javaRow.getByText("Not analyzed")).toBeVisible();
  await selectVisible.click();
  await expect(javaCheckbox).toBeChecked();
  await page.getByRole("button", { name: "Queue (2)", exact: true }).click();
  await expect(queue.getByText(/1 cached.*1 to analyze/)).toBeVisible();
  await queue.getByRole("button", { name: "Close", exact: true }).click();
  await selectVisible.click();
  await expect(page.getByRole("button", { name: /^Queue \(/ })).toHaveCount(0);

  await javaCheckbox.click();
  await page.getByRole("button", { name: "Add filtered to queue" }).click();
  await expect(
    page.getByText("Added 1 unanalyzed offer to queue (1 already analyzed)"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Queue (2)", exact: true }).click();
  await expect(queue.getByText(/0 cached.*2 to analyze/)).toBeVisible();
  await queue.getByRole("button", { name: "Run analysis" }).click();
  await expect(queue.getByRole("status")).toHaveText(
    "All queued offers analyzed!",
  );
  await queue.getByRole("button", { name: "Close", exact: true }).click();
  await expect(javaRow.getByRole("cell", { name: "32 / 100" })).toBeVisible();
  await expect(javaCheckbox).not.toBeChecked();

  await page.getByRole("button", { name: "Next page" }).click();
  await expect(
    table
      .getByRole("row", { name: /Data Platform Developer/ })
      .getByRole("cell", { name: "25 / 100" }),
  ).toBeVisible();
  const scoreColumn = table.getByRole("columnheader", { name: "Match score" });
  await scoreColumn.getByRole("button", { name: "Match score" }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get("sortBy") === "matchScore" &&
      !url.searchParams.has("page"),
  );
  await expect(scoreColumn).toHaveAttribute("aria-sort", "descending");
  await page.goBack();
  await expect(page).toHaveURL(
    (url) =>
      !url.searchParams.has("sortBy") && url.searchParams.get("page") === "2",
  );
});

test("isolates Demo scores from Live mode and keeps the BYOK key in memory", async ({
  page,
}) => {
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
    .getByRole("button", { name: /Senior Fullstack Engineer/ })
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
