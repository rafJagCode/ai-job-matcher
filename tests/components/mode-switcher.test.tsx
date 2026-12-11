import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ModeSwitcher } from "@/features/analysis/components/mode-switcher";
import type { AiMode } from "@/features/analysis/types";

function renderModeSwitcher() {
  function ModeSwitcherHarness() {
    const [mode, setMode] = useState<AiMode>("demo");
    return <ModeSwitcher mode={mode} onModeChange={setMode} />;
  }

  render(<ModeSwitcherHarness />);

  return {
    demoButton: screen.getByRole("button", { name: "Demo Mode" }),
    liveButton: screen.getByRole("button", { name: "Live (BYOK)" }),
  };
}

afterEach(cleanup);

describe("ModeSwitcher", () => {
  it("tabs to both buttons and switches modes with Enter and Space", async () => {
    const user = userEvent.setup();
    const { demoButton, liveButton } = renderModeSwitcher();

    await user.tab();
    expect(demoButton).toHaveFocus();
    expect(demoButton).toHaveAttribute("aria-pressed", "true");

    await user.tab();
    expect(liveButton).toHaveFocus();
    expect(liveButton).toHaveAttribute("aria-pressed", "false");

    await user.keyboard("{Enter}");
    expect(liveButton).toHaveAttribute("aria-pressed", "true");
    expect(demoButton).toHaveAttribute("aria-pressed", "false");

    await user.tab({ shift: true });
    expect(demoButton).toHaveFocus();
    await user.keyboard("[Space]");
    expect(demoButton).toHaveAttribute("aria-pressed", "true");
    expect(liveButton).toHaveAttribute("aria-pressed", "false");
  });

  it("moves focus and switches modes with the arrow keys", async () => {
    const user = userEvent.setup();
    const { demoButton, liveButton } = renderModeSwitcher();
    await user.tab();

    await user.keyboard("{ArrowRight}");
    expect(liveButton).toHaveFocus();
    expect(liveButton).toHaveAttribute("aria-pressed", "true");
    expect(demoButton).toHaveAttribute("aria-pressed", "false");

    await user.keyboard("{ArrowLeft}");
    expect(demoButton).toHaveFocus();
    expect(demoButton).toHaveAttribute("aria-pressed", "true");
    expect(liveButton).toHaveAttribute("aria-pressed", "false");
  });
});
