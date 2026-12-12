"use client";

import { FlaskConical, Radio } from "lucide-react";
import { useRef } from "react";
import type { AiMode } from "@/features/analysis/types";

type ModeSwitcherProps = {
  mode: AiMode;
  onModeChange: (mode: AiMode) => void;
};

const modes = [
  { value: "demo", label: "Demo Mode", icon: FlaskConical },
  { value: "live", label: "Live (BYOK)", icon: Radio },
] as const;

export function ModeSwitcher({ mode, onModeChange }: ModeSwitcherProps) {
  const demoButton = useRef<HTMLButtonElement>(null);
  const liveButton = useRef<HTMLButtonElement>(null);

  return (
    <fieldset className="grid w-full max-w-sm grid-cols-2 items-center gap-0.5 rounded-lg border bg-muted p-0.5 sm:inline-flex sm:w-fit sm:max-w-none">
      <legend className="sr-only">Analysis mode</legend>
      {modes.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          ref={value === "demo" ? demoButton : liveButton}
          type="button"
          aria-pressed={mode === value}
          onClick={() => {
            if (mode !== value) onModeChange(value);
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

            event.preventDefault();
            const otherButton =
              value === "demo" ? liveButton.current : demoButton.current;
            otherButton?.focus();
            otherButton?.click();
          }}
          className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:shadow-xs motion-safe:transition-colors aria-pressed:[&>svg]:text-amber-700 dark:aria-pressed:[&>svg]:text-primary"
        >
          <Icon aria-hidden="true" className="size-4" />
          {label}
        </button>
      ))}
    </fieldset>
  );
}
