'use client';

import { ShieldCheck } from "lucide-react";
import AIResponseSkeleton from "./AIResponseSkeleton";
import InsightsPanel from "@/components/property/InsightsPanel";
import { Project } from "@/types/project";

interface AIResponseProps {
  answer: string;
  provider: 'openai' | 'none';
  project: Project;
  isLoading: boolean;
}

export default function AIResponse({ answer, provider, project, isLoading }: AIResponseProps) {
  if (isLoading) return <AIResponseSkeleton />;

  if (provider === 'none') {
    return (
      <div className="p-4 bg-[var(--danger)]/10 border border-[var(--danger)]/20 rounded-[var(--radius)] text-[var(--danger)] text-sm">
        AI is currently unavailable. Please try again later.
      </div>
    );
  }

  const usedProjectData = (project.pros?.length ?? 0) > 0 || (project.amenities?.length ?? 0) > 0

  return (
    <div className="space-y-4">
      <div className="bg-[var(--surface-raised)] rounded-[var(--radius)] border border-[var(--border)] p-4 space-y-4">
        <p className="text-sm leading-relaxed whitespace-pre-line text-[var(--text-primary)]">
          {answer}
        </p>

        <div className="pt-4 border-t border-[var(--border)] space-y-3">
          <p className="text-xs font-semibold text-[var(--text-muted)]">Supporting data</p>
          <InsightsPanel 
            pros={project.pros} 
            cons={project.cons} 
            variant="card" 
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            {usedProjectData && (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--success)]" aria-hidden="true" />
                <span>Based on verified project data</span>
              </>
            )}
          </div>
          <span className="font-mono text-[11px] text-[var(--text-muted)] bg-[var(--surface)] px-2 py-0.5 rounded-[var(--radius-xs)] border border-[var(--border)]">
            {provider}
          </span>
        </div>
      </div>
    </div>
  );
}
