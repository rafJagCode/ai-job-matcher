"use client";

import { KeyRound, Layers, LoaderCircle, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { GlobalByokKeyDialog } from "@/features/analysis/components/byok-key-dialog";
import { ModeSwitcher } from "@/features/analysis/components/mode-switcher";
import { useApiKey } from "@/features/analysis/context/api-key-context";
import { useAnalysisRunner } from "@/features/analysis/hooks/use-analysis-runner";
import { useAnalysisStore } from "@/features/analysis/store/analysis-store";
import { cn } from "@/lib/utils";

const tabClass =
  "inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-md px-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-muted aria-[current=page]:text-foreground sm:gap-2 sm:px-3";

export function AppHeader() {
  const pathname = usePathname();
  const { hasApiKey } = useApiKey();
  const { mode, setMode, setConfigOpen, queuedKeys, lastOffersQuery } =
    useAnalysisStore();
  const { status, batchSucceeded, batchTotal } = useAnalysisRunner();
  const { resolvedTheme, setTheme } = useTheme();
  const keyStatus = hasApiKey ? "Key set" : "No key";

  return (
    <header className="sticky top-0 z-30 border-b bg-card text-card-foreground">
      <div className="mx-auto grid w-full max-w-[100rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-[1.125rem] py-2.5 [reading-flow:grid-rows] sm:px-4 md:px-6 lg:px-10 xl:min-h-[4.375rem] xl:grid-cols-[auto_auto_1fr_auto] xl:gap-x-6">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Layers aria-hidden="true" className="size-5" />
          </span>
          <span className="text-lg leading-tight font-semibold tracking-tight sm:text-base md:text-xl">
            AI Job Matcher
          </span>
        </div>

        <div className="col-span-2 row-start-2 flex justify-center sm:col-span-1 sm:justify-start xl:col-start-2 xl:row-start-1">
          <ModeSwitcher mode={mode} onModeChange={setMode} />
        </div>

        <nav
          aria-label="Main"
          className="col-span-2 row-start-3 mx-auto grid w-full max-w-sm grid-cols-2 items-center gap-0.5 max-sm:border max-sm:border-transparent max-sm:p-0.5 sm:col-span-1 sm:col-start-2 sm:row-start-2 sm:mx-0 sm:flex sm:w-auto sm:max-w-none sm:justify-end sm:gap-1 xl:col-start-3 xl:row-start-1 xl:justify-start"
        >
          <Link
            className={tabClass}
            href={lastOffersQuery ? `/${lastOffersQuery}` : "/"}
            aria-current={pathname === "/" ? "page" : undefined}
          >
            Offers
          </Link>
          <Link
            className={tabClass}
            href="/analysis"
            aria-current={pathname === "/analysis" ? "page" : undefined}
          >
            Analysis
            <Badge variant="outline" className="bg-card tabular-nums">
              {queuedKeys.length}
            </Badge>
            {status === "running" && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                <LoaderCircle
                  aria-hidden="true"
                  className="hidden size-3.5 motion-safe:animate-spin sm:block"
                />
                {batchSucceeded}/{batchTotal}
              </span>
            )}
          </Link>
        </nav>

        <div className="col-start-2 row-start-1 flex items-center gap-1.5 sm:gap-2 lg:gap-3 xl:col-start-4">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="relative size-9 bg-card text-[0.8125rem] sm:w-auto dark:bg-card"
                  aria-label={`Configure AI & Key (${keyStatus})`}
                  aria-haspopup="dialog"
                  onClick={() => setConfigOpen(true)}
                />
              }
            >
              <KeyRound aria-hidden="true" className="size-4" />
              <span className="hidden sm:inline">Configure AI &amp; Key</span>
              <Badge
                variant="secondary"
                className="h-5 gap-1 rounded-sm px-1.5 font-mono text-[0.625rem] font-normal text-muted-foreground max-sm:absolute max-sm:top-1 max-sm:right-1 max-sm:size-2 max-sm:border-0 max-sm:p-0"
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
                <span className="hidden sm:inline">{keyStatus}</span>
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
      <GlobalByokKeyDialog />
    </header>
  );
}
