"use client";

import { Eye, EyeOff, KeyRound } from "lucide-react";
import { type FormEvent, useId, useRef, useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_USER_PROMPT,
  OPENROUTER_MODELS,
} from "@/features/analysis/constants";
import type { AiMode, OpenRouterModelId } from "@/features/analysis/types";
import { useApiKey } from "../context/api-key-context";
import { useAnalysisStore } from "../store/analysis-store";

type AiConfiguration = {
  apiKey: string;
  modelId: OpenRouterModelId;
  userPrompt: string;
};

type ByokKeyDialogProps = AiConfiguration & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: AiMode;
  onSave: (next: AiConfiguration) => void;
  onClearKey: () => void;
};

const modelItems = OPENROUTER_MODELS.map(({ id, label }) => ({
  value: id,
  label,
}));

function ConfigurationForm({
  apiKey,
  modelId,
  userPrompt,
  onSave,
  onClearKey,
}: Omit<ByokKeyDialogProps, "open" | "onOpenChange" | "mode">) {
  const [draftApiKey, setDraftApiKey] = useState(apiKey);
  const [draftModelId, setDraftModelId] = useState(modelId);
  const [draftPrompt, setDraftPrompt] = useState(userPrompt);
  const [showKey, setShowKey] = useState(false);
  const [promptInvalid, setPromptInvalid] = useState(false);
  const id = useId();
  const keyInput = useRef<HTMLInputElement>(null);
  const promptInput = useRef<HTMLTextAreaElement>(null);

  function submitConfiguration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prompt = draftPrompt.trim();
    if (!prompt) {
      setPromptInvalid(true);
      promptInput.current?.focus();
      return;
    }

    onSave({
      apiKey: draftApiKey.trim(),
      modelId: draftModelId,
      userPrompt: prompt,
    });
  }

  function clearKey() {
    setDraftApiKey("");
    setShowKey(false);
    onClearKey();
    keyInput.current?.focus();
  }

  function changePrompt(value: string) {
    setDraftPrompt(value);
    setPromptInvalid(false);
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

      <div className="space-y-2">
        <Label htmlFor={`${id}-model`} className="cursor-pointer">
          Model
        </Label>
        <Select<OpenRouterModelId>
          items={modelItems}
          value={draftModelId}
          onValueChange={(value) => {
            if (value !== null) setDraftModelId(value);
          }}
        >
          <SelectTrigger
            id={`${id}-model`}
            className="w-full data-[size=default]:h-10"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            {OPENROUTER_MODELS.map(({ id, label, description }) => (
              <SelectItem
                key={id}
                value={id}
                label={label}
                className="px-2.5 py-2 pr-8"
              >
                <span className="block whitespace-normal">
                  <span className="block font-medium">{label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {description}
                  </span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2">
          <Label htmlFor={`${id}-prompt`} className="cursor-pointer">
            Developer profile &amp; preferences
          </Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => changePrompt(DEFAULT_USER_PROMPT)}
          >
            Reset to default
          </Button>
        </div>
        <Textarea
          ref={promptInput}
          id={`${id}-prompt`}
          value={draftPrompt}
          onChange={(event) => changePrompt(event.target.value)}
          required
          aria-invalid={promptInvalid}
          aria-describedby={promptInvalid ? `${id}-prompt-error` : undefined}
          className="max-h-52 min-h-24 resize-y"
        />
        {promptInvalid && (
          <p
            id={`${id}-prompt-error`}
            className="text-sm text-destructive"
            role="alert"
          >
            Enter your developer profile and preferences.
          </p>
        )}
      </div>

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
    setModelId,
    setUserPrompt,
  } = useAnalysisStore();

  return (
    <ByokKeyDialog
      open={isConfigOpen}
      onOpenChange={setConfigOpen}
      mode={mode}
      apiKey={apiKey}
      modelId={modelId}
      userPrompt={userPrompt}
      onSave={(next) => {
        setApiKey(next.apiKey);
        setModelId(next.modelId);
        setUserPrompt(next.userPrompt);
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
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-card text-card-foreground sm:max-w-md sm:p-5 data-closed:animate-none"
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
            logs. It is sent only during live analysis requests.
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
