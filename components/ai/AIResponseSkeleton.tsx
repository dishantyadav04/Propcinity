import { Loader2 } from "lucide-react";
import Skeleton from "@/components/ui/Skeleton";

export default function AIResponseSkeleton() {
  return (
    <div className="space-y-4 p-4 bg-[var(--background)] rounded-[var(--radius)] border border-[var(--border)]">
      <div className="flex items-center gap-2">
        <Loader2 className="w-3.5 h-3.5 text-[var(--primary-strong)] animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <span className="text-xs font-medium text-[var(--text-muted)]">Analyzing project data...</span>
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-[90%]" />
        <Skeleton className="h-4 w-[75%]" />
      </div>
    </div>
  );
}
