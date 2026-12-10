"use client";

import { KeyRound, Layers, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ModeSwitcher } from "@/features/analysis/components/mode-switcher";
import type { AiMode } from "@/features/analysis/types";
import { cn } from "@/lib/utils";

type AppHeaderProps = {
  mode: AiMode;
  onModeChange: (mode: AiMode) => void;
  hasApiKey: boolean;
  onConfigureAi: () => void;
};

export function AppHeader({
  mode,
  onModeChange,
  hasApiKey,
  onConfigureAi,
}: AppHeaderProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const keyStatus = hasApiKey ? "Key set" : "No key";

  return (
    <header className="sticky top-0 z-30 border-b bg-card text-card-foreground">
      <div className="mx-auto grid w-full max-w-[100rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-[1.125rem] pt-2 pb-2.5 [reading-flow:grid-rows] sm:min-h-[4.375rem] sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:px-4 sm:py-0 md:px-6 lg:px-10">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Layers aria-hidden="true" className="size-5" />
          </span>
          <span className="text-lg leading-tight font-semibold tracking-tight sm:text-base md:text-xl">
            AI Job Matcher
          </span>
        </div>

        <div className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
          <ModeSwitcher mode={mode} onModeChange={onModeChange} />
        </div>

        <div className="col-start-2 row-start-1 flex items-center gap-1.5 sm:col-start-3 sm:gap-2 lg:gap-3">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="size-9 bg-card text-[0.8125rem] sm:w-auto dark:bg-card"
                  aria-label={`Configure AI & Key (${keyStatus})`}
                  onClick={onConfigureAi}
                />
              }
            >
              <KeyRound aria-hidden="true" className="size-4" />
              <span className="hidden sm:inline">Configure AI &amp; Key</span>
              <Badge
                variant="secondary"
                className="hidden h-5 gap-1 rounded-sm px-1.5 font-mono text-[0.625rem] font-normal text-muted-foreground sm:inline-flex"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 rounded-full",
                    hasApiKey
                      ? "bg-emerald-600 dark:bg-emerald-400"
                      : "bg-primary",
                  )}
                />
                {keyStatus}
              </Badge>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="sm:hidden">
              Configure AI &amp; Key ({keyStatus})
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  className="bg-card dark:bg-card"
                  aria-label="Toggle light and dark theme"
                  onClick={() =>
                    setTheme(resolvedTheme === "light" ? "dark" : "light")
                  }
                />
              }
            >
              <Sun aria-hidden="true" className="size-4 dark:hidden" />
              <Moon aria-hidden="true" className="hidden size-4 dark:block" />
            </TooltipTrigger>
            <TooltipContent side="bottom">
              Toggle light and dark theme
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
