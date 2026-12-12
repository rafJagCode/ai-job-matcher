import { Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

type EmptyStateProps = {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({
  title,
  description,
  icon = <Inbox className="size-5" />,
  action,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border bg-card px-5 py-8 text-center text-card-foreground">
      <span
        aria-hidden="true"
        className="grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground"
      >
        {icon}
      </span>
      <div className="max-w-sm space-y-1">
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {action ??
        (actionLabel && onAction && (
          <Button type="button" variant="outline" onClick={onAction}>
            {actionLabel}
          </Button>
        ))}
    </div>
  );
}
