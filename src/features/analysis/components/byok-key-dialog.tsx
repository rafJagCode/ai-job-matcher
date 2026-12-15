"use client";

import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { type FormEvent, type Ref, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_ANALYSIS_MODELS,
  DEFAULT_DECISION_MODELS,
  DEFAULT_DECISION_PROMPT,
  DEFAULT_USER_PROMPT,
  MAX_PROMPT_LENGTH,
} from "@/features/analysis/constants";
import type { AiMode, OpenRouterModelId } from "@/features/analysis/types";
import { useApiKey } from "../context/api-key-context";
import { OpenRouterModelsResponseSchema } from "../schemas";
import { useAnalysisStore } from "../store/analysis-store";
import { ModelCombobox } from "./model-combobox";

type AiConfiguration = {
  apiKey: string;
  modelId: OpenRouterModelId;
  userPrompt: string;
  decisionModelId: OpenRouterModelId;
  decisionPrompt: string;
};

type ByokKeyDialogProps = AiConfiguration & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: AiMode;
  onSave: (next: AiConfiguration) => void;
  onClearKey: () => void;
};

type PromptFieldProps = {
  label: string;
  value: string;
  defaultValue: string;
  inputRef: Ref<HTMLTextAreaElement>;
  error?: string;
  onChange: (value: string) => void;
};

function formatCharacterCount(count: number) {
  return count.toLocaleString("en-US").replaceAll(",", " ");
}

const promptLimit = formatCharacterCount(MAX_PROMPT_LENGTH);

function getPromptError(value: string, emptyMessage: string) {
  if (value.length > MAX_PROMPT_LENGTH)
    return `Use ${promptLimit} characters or fewer.`;
  if (!value.trim()) return emptyMessage;
}

function PromptField({
  label,
  value,
  defaultValue,
  inputRef,
  error,
  onChange,
}: PromptFieldProps) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={`${id}-label`} className="space-y-1.5">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2">
        <Label id={`${id}-label`} htmlFor={id} className="cursor-pointer">
          {label}
        </Label>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => onChange(defaultValue)}
        >
          Reset to default
        </Button>
      </div>
      <Textarea
        ref={inputRef}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-count ${id}-error` : `${id}-count`}
        className="max-h-52 min-h-24 resize-y"
      />
      <p
        id={`${id}-count`}
        className="text-right text-xs text-muted-foreground tabular-nums"
      >
        {formatCharacterCount(value.length)} / {promptLimit}
      </p>
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function ConfigurationForm({
  apiKey,
  modelId,
  userPrompt,
  decisionModelId,
  decisionPrompt,
  onSave,
  onClearKey,
}: Omit<ByokKeyDialogProps, "open" | "onOpenChange" | "mode">) {
  const [draftApiKey, setDraftApiKey] = useState(apiKey);
  const [draftModelId, setDraftModelId] = useState(modelId);
  const [draftUserPrompt, setDraftUserPrompt] = useState(userPrompt);
  const [draftDecisionModelId, setDraftDecisionModelId] =
    useState(decisionModelId);
  const [draftDecisionPrompt, setDraftDecisionPrompt] =
    useState(decisionPrompt);
  const [showKey, setShowKey] = useState(false);
  const decisionPromptError = getPromptError(
    draftDecisionPrompt,
    "Enter your screening criteria.",
  );
  const userPromptError = getPromptError(
    draftUserPrompt,
    "Enter your developer profile and preferences.",
  );
  const id = useId();
  const keyInput = useRef<HTMLInputElement>(null);
  const userPromptInput = useRef<HTMLTextAreaElement>(null);
  const decisionPromptInput = useRef<HTMLTextAreaElement>(null);
  const {
    data: catalog,
    isPending,
    isError,
  } = useQuery({
    queryKey: ["openrouter-models"],
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/models", { signal });
      if (!response.ok) throw new Error("Unable to load OpenRouter models.");
      return OpenRouterModelsResponseSchema.parse(await response.json());
    },
    staleTime: 60 * 60 * 1000,
    retry: false,
  });

  function submitConfiguration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (decisionPromptError || userPromptError) {
      const invalidInput = decisionPromptError
        ? decisionPromptInput
        : userPromptInput;
      invalidInput.current?.focus();
      return;
    }

    onSave({
      apiKey: draftApiKey.trim(),
      modelId: draftModelId,
      userPrompt: draftUserPrompt.trim(),
      decisionModelId: draftDecisionModelId,
      decisionPrompt: draftDecisionPrompt.trim(),
    });
  }

  function clearKey() {
    setDraftApiKey("");
    setShowKey(false);
    onClearKey();
    keyInput.current?.focus();
  }

  return (
    <form className="space-y-4" noValidate onSubmit={submitConfiguration}>
      <div className="space-y-1.5">
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2">
          <Label htmlFor={`${id}-key`} className="cursor-pointer">
            OpenRouter API key
          </Label>
          {(apiKey || draftApiKey) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={clearKey}
            >
              Clear key
            </Button>
          )}
        </div>
        <div className="relative">
          <Input
            ref={keyInput}
            id={`${id}-key`}
            type={showKey ? "text" : "password"}
            placeholder="sk-or-v1-..."
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={draftApiKey}
            onChange={(event) => setDraftApiKey(event.target.value)}
            className="h-10 pr-11"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-1 right-1 text-muted-foreground"
            aria-label={showKey ? "Hide API key" : "Show API key"}
            aria-controls={`${id}-key`}
            onClick={() => setShowKey((visible) => !visible)}
          >
            {showKey ? (
              <EyeOff aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      <ModelCombobox
        label="Analysis model"
        models={catalog?.analysisModels ?? DEFAULT_ANALYSIS_MODELS}
        defaults={DEFAULT_ANALYSIS_MODELS}
        value={draftModelId}
        onChange={setDraftModelId}
      />
      <ModelCombobox
        label="Decision model"
        models={catalog?.decisionModels ?? DEFAULT_DECISION_MODELS}
        defaults={DEFAULT_DECISION_MODELS}
        value={draftDecisionModelId}
        onChange={setDraftDecisionModelId}
      />
      {(isPending || isError || catalog?.isFallback) && (
        <p role="status" className="text-xs text-muted-foreground">
          {isPending
            ? "Loading OpenRouter models…"
            : "Live catalog unavailable. Showing default models."}
        </p>
      )}
      <PromptField
        label="Screening criteria (Decision prompt)"
        value={draftDecisionPrompt}
        defaultValue={DEFAULT_DECISION_PROMPT}
        inputRef={decisionPromptInput}
        onChange={setDraftDecisionPrompt}
        error={decisionPromptError}
      />
      <PromptField
        label="Developer profile (Analysis prompt)"
        value={draftUserPrompt}
        defaultValue={DEFAULT_USER_PROMPT}
        inputRef={userPromptInput}
        onChange={setDraftUserPrompt}
        error={userPromptError}
      />

      <Button type="submit" size="lg" className="px-3.5">
        Save configuration
      </Button>
    </form>
  );
}

export function GlobalByokKeyDialog() {
  const { apiKey, setApiKey, clearApiKey } = useApiKey();
  const {
    isConfigOpen,
    setConfigOpen,
    mode,
    modelId,
    userPrompt,
    decisionModelId,
    decisionPrompt,
    setModelId,
    setUserPrompt,
    setDecisionModelId,
    setDecisionPrompt,
  } = useAnalysisStore();

  return (
    <ByokKeyDialog
      open={isConfigOpen}
      onOpenChange={setConfigOpen}
      mode={mode}
      apiKey={apiKey}
      modelId={modelId}
      userPrompt={userPrompt}
      decisionModelId={decisionModelId}
      decisionPrompt={decisionPrompt}
      onSave={(next) => {
        setApiKey(next.apiKey);
        setModelId(next.modelId);
        setUserPrompt(next.userPrompt);
        setDecisionModelId(next.decisionModelId);
        setDecisionPrompt(next.decisionPrompt);
        toast.success("AI configuration saved.");
      }}
      onClearKey={() => {
        clearApiKey();
        toast.success("OpenRouter API key cleared.");
      }}
    />
  );
}

export function ByokKeyDialog({
  open,
  onOpenChange,
  mode,
  onSave,
  ...configuration
}: ByokKeyDialogProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        initialFocus={titleRef}
        className="max-h-[85vh] overflow-y-auto overscroll-contain rounded-2xl bg-card text-card-foreground supports-[height:100dvh]:max-h-[85dvh] sm:max-w-lg sm:p-5 data-closed:animate-none"
      >
        <DialogHeader className="gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <KeyRound aria-hidden="true" className="size-5" />
          </span>
          <DialogTitle
            ref={titleRef}
            tabIndex={-1}
            className="text-xl font-semibold tracking-tight outline-none"
          >
            Configure AI &amp; Key
          </DialogTitle>
          <DialogDescription className="leading-relaxed">
            Your OpenRouter API key stays in React memory for this tab. The app
            never stores it in localStorage, sessionStorage, the database, or
            logs. It is sent only during live execution requests. Prompts and AI
            results are stored server-side under a shared SHA-256 cache key so
            identical runs can reuse results without extra OpenRouter charges.
          </DialogDescription>
          {mode === "demo" && (
            <p className="rounded-lg bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              Switch to <span className="font-medium">Live (BYOK)</span> in the
              header to run live analyses.
            </p>
          )}
        </DialogHeader>
        {open && (
          <ConfigurationForm
            {...configuration}
            onSave={(next) => {
              onSave(next);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
