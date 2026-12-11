import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

type ErrorStateProps = {
  title: string;
  description: string;
  onRetry?: () => void;
};

export function ErrorState({ title, description, onRetry }: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border bg-card px-5 py-8 text-center text-card-foreground">
      <span
        aria-hidden="true"
        className="grid size-10 place-items-center rounded-lg bg-destructive/10 text-destructive"
      >
        <CircleAlert className="size-5" />
      </span>
      <div role="alert" className="max-w-sm space-y-1">
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {onRetry && (
        <Button type="button" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
