import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ByokKeyDialog } from "@/features/analysis/components/byok-key-dialog";
import {
  DEFAULT_ANALYSIS_MODELS,
  DEFAULT_DECISION_MODEL_ID,
  DEFAULT_DECISION_MODELS,
  DEFAULT_DECISION_PROMPT,
  DEFAULT_OPENROUTER_MODEL_ID,
  DEFAULT_USER_PROMPT,
} from "@/features/analysis/constants";
import type { OpenRouterModelsResponse } from "@/features/analysis/types";

type Props = ComponentProps<typeof ByokKeyDialog>;

const customPrompt = "I build accessible React apps and prefer remote roles.";
const customCriteria = "Pass React roles that support remote work.";
const screeningLabel = "Screening criteria (Decision prompt)";
const profileLabel = "Developer profile (Analysis prompt)";

const analysisModel = {
  id: "example/analysis-v2",
  name: "Example: Structured Analysis",
  description: "A structured output model for analysis.",
  pricingPrompt: "0.0000005",
  pricingCompletion: "0.000002",
};
const decisionModel = {
  id: "example/screening-v2",
  name: "Example: Decisions",
  description: null,
  pricingPrompt: null,
  pricingCompletion: null,
};
const catalog: OpenRouterModelsResponse = {
  analysisModels: [...DEFAULT_ANALYSIS_MODELS, analysisModel],
  decisionModels: [...DEFAULT_DECISION_MODELS, decisionModel],
  isFallback: false,
};

function renderDialog(overrides: Partial<Props> = {}, status = 200) {
  const fetchModels = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) => {
      if (input !== "/api/models")
        throw new Error(`Unexpected request to ${input}`);
      return Response.json(catalog, { status });
    });
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <ByokKeyDialog
        open
        mode="live"
        apiKey=""
        modelId={DEFAULT_OPENROUTER_MODEL_ID}
        decisionModelId={DEFAULT_DECISION_MODEL_ID}
        userPrompt={customPrompt}
        decisionPrompt={customCriteria}
        onOpenChange={vi.fn()}
        onSave={vi.fn()}
        onClearKey={vi.fn()}
        {...overrides}
      />
    </QueryClientProvider>,
  );

  return {
    dialog: within(screen.getByRole("dialog", { name: "Configure AI & Key" })),
    fetchModels,
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ByokKeyDialog", () => {
  it("renders the key input, both model pickers, and both prompts", () => {
    const { dialog } = renderDialog();

    expect(dialog.getByLabelText("OpenRouter API key")).toHaveAttribute(
      "type",
      "password",
    );
    expect(
      dialog.getByRole("button", {
        name: "Analysis model OpenAI: GPT-4o-mini",
      }),
    ).toBeVisible();
    expect(
      dialog.getByRole("button", {
        name: "Decision model Google: Gemini Decision 1",
      }),
    ).toBeVisible();
    expect(dialog.getByRole("textbox", { name: screeningLabel })).toHaveValue(
      customCriteria,
    );
    expect(dialog.getByRole("textbox", { name: profileLabel })).toHaveValue(
      customPrompt,
    );
  });

  it("searches both catalogs and saves the selected models, edited prompts, and key in memory", async () => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    const setItem = vi.spyOn(window.Storage.prototype, "setItem");
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onOpenChange = vi.fn();
    const apiKey = "test-openrouter-key";
    const userPrompt = "I prefer hybrid design system roles.";
    const decisionPrompt = "Pass design system roles.";
    const { dialog, fetchModels } = renderDialog({
      apiKey,
      onSave,
      onOpenChange,
    });

    await user.click(dialog.getByRole("button", { name: /^Analysis model/ }));
    const analysisSearch = dialog.getByRole("combobox", {
      name: "Search analysis models",
    });
    await waitFor(() => expect(analysisSearch).toHaveFocus());
    await user.type(analysisSearch, "Structured Analysis");
    const analysisOption = await dialog.findByRole("option", {
      name: /Example: Structured Analysis/,
    });
    expect(dialog.getAllByRole("option")).toEqual([analysisOption]);
    expect(analysisOption).toHaveTextContent(analysisModel.id);
    expect(analysisOption).toHaveTextContent(
      "$0.50 input · $2.00 output per 1M tokens",
    );
    expect(analysisOption).toHaveTextContent(analysisModel.description);
    await user.keyboard("{Enter}");
    expect(
      dialog.queryByRole("combobox", { name: "Search analysis models" }),
    ).not.toBeInTheDocument();
    expect(
      dialog.getByRole("button", {
        name: `Analysis model ${analysisModel.name}`,
      }),
    ).toHaveFocus();

    await user.click(dialog.getByRole("button", { name: /^Decision model/ }));
    const decisionSearch = dialog.getByRole("combobox", {
      name: "Search decision models",
    });
    await user.type(decisionSearch, "unknown-model");
    expect(dialog.getByText("No models match your search.")).toBeVisible();
    await user.keyboard("{Enter}");
    expect(onSave).not.toHaveBeenCalled();
    await user.clear(decisionSearch);
    await user.type(decisionSearch, decisionModel.id);
    const decisionOption = dialog.getByRole("option", {
      name: /Example: Decisions/,
    });
    expect(dialog.getAllByRole("option")).toEqual([decisionOption]);
    expect(decisionOption).toHaveTextContent("Pricing unavailable");
    await user.click(decisionOption);

    const keyInput = dialog.getByLabelText("OpenRouter API key");
    await user.clear(keyInput);
    await user.type(keyInput, ` ${apiKey}-updated `);
    const profile = dialog.getByRole("textbox", { name: profileLabel });
    await user.clear(profile);
    await user.type(profile, ` ${userPrompt} `);
    const criteria = dialog.getByRole("textbox", { name: screeningLabel });
    await user.clear(criteria);
    await user.type(criteria, ` ${decisionPrompt} `);
    await user.click(
      dialog.getByRole("button", { name: "Save configuration" }),
    );

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      apiKey: `${apiKey}-updated`,
      modelId: analysisModel.id,
      userPrompt,
      decisionModelId: decisionModel.id,
      decisionPrompt,
    });
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(fetchModels).toHaveBeenCalledExactlyOnceWith("/api/models", {
      signal: expect.any(AbortSignal),
    });
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(setItem).not.toHaveBeenCalled();
  });

  it("clears an existing API key and notifies the caller", async () => {
    const user = userEvent.setup();
    const onClearKey = vi.fn();
    const setItem = vi.spyOn(window.Storage.prototype, "setItem");
    const removeItem = vi.spyOn(window.Storage.prototype, "removeItem");
    const { dialog } = renderDialog({
      apiKey: "test-openrouter-key",
      onClearKey,
    });
    const keyInput = dialog.getByLabelText("OpenRouter API key");
    expect(keyInput).toHaveValue("test-openrouter-key");

    await user.click(dialog.getByRole("button", { name: "Clear key" }));

    expect(onClearKey).toHaveBeenCalledTimes(1);
    expect(keyInput).toHaveValue("");
    expect(setItem).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
  });

  it("resets each prompt independently", async () => {
    const user = userEvent.setup();
    const { dialog } = renderDialog();
    const profile = within(dialog.getByRole("group", { name: profileLabel }));
    const criteria = within(
      dialog.getByRole("group", { name: screeningLabel }),
    );

    await user.click(
      criteria.getByRole("button", { name: "Reset to default" }),
    );
    expect(criteria.getByRole("textbox")).toHaveValue(DEFAULT_DECISION_PROMPT);
    expect(profile.getByRole("textbox")).toHaveValue(customPrompt);

    await user.click(profile.getByRole("button", { name: "Reset to default" }));
    expect(profile.getByRole("textbox")).toHaveValue(DEFAULT_USER_PROMPT);
  });

  it("counts both prompts and prevents saving empty or oversized values", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const { dialog } = renderDialog({ onSave });
    const decisionPrompt = dialog.getByRole("textbox", {
      name: screeningLabel,
    });
    const userPrompt = dialog.getByRole("textbox", { name: profileLabel });
    const save = dialog.getByRole("button", { name: "Save configuration" });

    fireEvent.change(decisionPrompt, { target: { value: "d".repeat(16_001) } });
    fireEvent.change(userPrompt, { target: { value: "" } });
    expect(decisionPrompt).toHaveAccessibleDescription(
      "16 001 / 16 000 Use 16 000 characters or fewer.",
    );
    expect(userPrompt).toHaveAccessibleDescription(
      "0 / 16 000 Enter your developer profile and preferences.",
    );
    await user.click(save);
    expect(onSave).not.toHaveBeenCalled();
    expect(decisionPrompt).toHaveFocus();

    fireEvent.change(decisionPrompt, { target: { value: "d".repeat(16_000) } });
    fireEvent.change(userPrompt, { target: { value: "a".repeat(5_000) } });
    expect(decisionPrompt).toHaveAccessibleDescription("16 000 / 16 000");
    expect(userPrompt).toHaveAccessibleDescription("5 000 / 16 000");
    await user.click(save);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("shows default models if loading fails and closes the picker on Escape", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { dialog } = renderDialog({ onOpenChange }, 503);
    expect(
      await dialog.findByText(
        "Live catalog unavailable. Showing default models.",
      ),
    ).toBeVisible();

    const trigger = dialog.getByRole("button", { name: /^Decision model/ });
    await user.click(trigger);
    expect(
      dialog.getByRole("option", { name: /Typesafe: JEV 1.14/ }),
    ).toBeVisible();
    await user.keyboard("{Escape}");
    expect(dialog.queryByRole("combobox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
