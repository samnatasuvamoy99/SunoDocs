import { cn } from "@/lib/utils/cn";

interface LoadingStateProps {
  label?: string;
  className?: string;
}

export function LoadingState({
  label = "Loading workspace...",
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center gap-3 py-14 text-center",
        className
      )}
    >
      <div className="h-7 w-7 rounded-full border-2 border-primary-soft border-t-primary animate-spin" />
      <p className="text-sm font-medium text-muted">{label}</p>
    </div>
  );
}
