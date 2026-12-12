import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronsUpDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OpenRouterModelCatalogItem, OpenRouterModelId } from "../types";

const priceFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 6,
});

function formatPrice(price: string | null) {
  if (!price?.trim()) return null;
  const amount = Number(price) * 1_000_000;
  return Number.isFinite(amount) && amount >= 0
    ? priceFormat.format(amount)
    : null;
}

function modelPricing(model: OpenRouterModelCatalogItem) {
  const input = formatPrice(model.pricingPrompt);
  const output = formatPrice(model.pricingCompletion);
  if (input === null && output === null) return "Pricing unavailable";
  return `${input ?? "N/A"} input · ${output ?? "N/A"} output per 1M tokens`;
}

function matchesSearch(model: OpenRouterModelCatalogItem, query: string) {
  const term = query.trim().toLowerCase();
  return (
    model.name.toLowerCase().includes(term) ||
    model.id.toLowerCase().includes(term)
  );
}

type ModelComboboxProps = {
  label: string;
  models: OpenRouterModelCatalogItem[];
  defaults: OpenRouterModelCatalogItem[];
  value: OpenRouterModelId;
  onChange: (value: OpenRouterModelId) => void;
};

export function ModelCombobox({
  label,
  models,
  defaults,
  value,
  onChange,
}: ModelComboboxProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const selectedModel = models.find((model) => model.id === value);
  const selectedName =
    selectedModel?.name ??
    defaults.find((model) => model.id === value)?.name ??
    value;

  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  function closePanel() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div className="space-y-1.5">
      <Label
        id={`${id}-label`}
        htmlFor={`${id}-trigger`}
        className="cursor-pointer"
      >
        {label}
      </Label>
      <Button
        ref={triggerRef}
        id={`${id}-trigger`}
        type="button"
        variant="outline"
        className="h-10 w-full justify-between px-3"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        onClick={() => setOpen(!open)}
      >
        <span id={`${id}-value`} className="truncate">
          {selectedName}
        </span>
        <ChevronsUpDown aria-hidden="true" className="text-muted-foreground" />
      </Button>
      {open && (
        <div
          id={`${id}-panel`}
          className="space-y-1.5 rounded-lg border p-1.5"
          onKeyDownCapture={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            closePanel();
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
        >
          <Combobox.Root
            inline
            open
            items={models}
            value={selectedModel ?? null}
            defaultInputValue=""
            filter={matchesSearch}
            autoHighlight
            itemToStringLabel={(model) => model.name}
            itemToStringValue={(model) => model.id}
            isItemEqualToValue={(model, selected) => model.id === selected.id}
            onValueChange={(model) => {
              if (!model) return;
              onChange(model.id);
              closePanel();
            }}
          >
            <Combobox.Input
              ref={searchRef}
              render={<Input />}
              aria-label={`Search ${label.toLowerCase()}s`}
              placeholder="Search by name or ID"
            />
            <Combobox.Empty className="px-2 py-2 text-sm text-muted-foreground empty:hidden">
              No models match your search.
            </Combobox.Empty>
            <Combobox.List className="max-h-52 overflow-y-auto overscroll-contain empty:hidden">
              {(model: OpenRouterModelCatalogItem) => (
                <Combobox.Item
                  key={model.id}
                  value={model}
                  className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-md px-2 py-2 data-highlighted:bg-muted"
                >
                  <span className="min-w-0 space-y-0.5">
                    <span className="block font-medium wrap-break-word">
                      {model.name}
                    </span>
                    <span className="block text-xs wrap-break-word text-muted-foreground">
                      {model.id}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {modelPricing(model)}
                    </span>
                    {model.description && (
                      <span className="line-clamp-2 text-xs text-muted-foreground">
                        {model.description}
                      </span>
                    )}
                  </span>
                  <Combobox.ItemIndicator>
                    <Check aria-hidden="true" className="size-4" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Root>
        </div>
      )}
    </div>
  );
}
