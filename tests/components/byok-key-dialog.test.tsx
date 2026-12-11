import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ByokKeyDialog } from "@/features/analysis/components/byok-key-dialog";
import {
  DEFAULT_OPENROUTER_MODEL_ID,
  DEFAULT_USER_PROMPT,
  OPENROUTER_MODEL_IDS,
} from "@/features/analysis/constants";

type Props = ComponentProps<typeof ByokKeyDialog>;

const customPrompt = "I build accessible React apps and prefer remote roles.";

function renderDialog(overrides: Partial<Props> = {}) {
  render(
    <ByokKeyDialog
      open
      mode="live"
      apiKey=""
      modelId={DEFAULT_OPENROUTER_MODEL_ID}
      userPrompt={customPrompt}
      onOpenChange={vi.fn()}
      onSave={vi.fn()}
      onClearKey={vi.fn()}
      {...overrides}
    />,
  );

  return within(screen.getByRole("dialog", { name: "Configure AI & Key" }));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ByokKeyDialog", () => {
  it("renders the key input, model selector, and developer profile in the open dialog", () => {
    const dialog = renderDialog();

    expect(dialog.getByLabelText("OpenRouter API key")).toHaveAttribute(
      "type",
      "password",
    );
    expect(dialog.getByRole("combobox", { name: "Model" })).toHaveTextContent(
      "GPT-4o mini",
    );
    expect(
      dialog.getByRole("textbox", { name: "Developer profile & preferences" }),
    ).toHaveValue(customPrompt);
  });

  it("saves the edited configuration without writing the API key to browser storage", async () => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    const setItem = vi.spyOn(window.Storage.prototype, "setItem");
    const user = userEvent.setup();
    const onSave = vi.fn();
    const modelId = OPENROUTER_MODEL_IDS[1];
    const dialog = renderDialog({ modelId, onSave });
    const apiKey = "test-openrouter-key";
    const userPrompt = "I prefer hybrid design system roles.";
    const prompt = dialog.getByRole("textbox", {
      name: "Developer profile & preferences",
    });

    await user.type(dialog.getByLabelText("OpenRouter API key"), apiKey);
    await user.clear(prompt);
    await user.type(prompt, userPrompt);
    await user.click(
      dialog.getByRole("button", { name: "Save configuration" }),
    );

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      apiKey,
      modelId,
      userPrompt,
    });
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(setItem).not.toHaveBeenCalled();
  });

  it("clears an existing API key and notifies the caller", async () => {
    const user = userEvent.setup();
    const onClearKey = vi.fn();
    const dialog = renderDialog({ apiKey: "test-openrouter-key", onClearKey });
    const keyInput = dialog.getByLabelText("OpenRouter API key");
    expect(keyInput).toHaveValue("test-openrouter-key");

    await user.click(dialog.getByRole("button", { name: "Clear key" }));

    expect(onClearKey).toHaveBeenCalledTimes(1);
    expect(keyInput).toHaveValue("");
  });

  it("restores the default developer profile when reset is clicked", async () => {
    const user = userEvent.setup();
    const dialog = renderDialog();
    const prompt = dialog.getByRole("textbox", {
      name: "Developer profile & preferences",
    });
    expect(prompt).toHaveValue(customPrompt);

    await user.click(dialog.getByRole("button", { name: "Reset to default" }));

    expect(prompt).toHaveValue(DEFAULT_USER_PROMPT);
  });
});
