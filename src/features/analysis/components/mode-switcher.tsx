"use client";

import { FlaskConical, Radio } from "lucide-react";
import { useId } from "react";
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
  const groupName = useId();

  return (
    <fieldset className="inline-flex w-fit items-center gap-0.5 rounded-lg border bg-muted p-0.5">
      <legend className="sr-only">Analysis mode</legend>
      {modes.map(({ value, label, icon: Icon }) => (
        <label key={value} className="cursor-pointer">
          <input
            className="peer sr-only"
            type="radio"
            name={groupName}
            value={value}
            checked={mode === value}
            onChange={() => onModeChange(value)}
          />
          <span className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm whitespace-nowrap text-muted-foreground peer-checked:bg-card peer-checked:font-semibold peer-checked:text-foreground peer-checked:shadow-xs peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-ring hover:text-foreground motion-safe:transition-colors peer-checked:[&>svg]:text-amber-700 dark:peer-checked:[&>svg]:text-primary">
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
