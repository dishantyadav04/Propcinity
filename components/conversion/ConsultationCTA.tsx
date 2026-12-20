'use client';

import { CalendarDays, MessageSquareText } from "lucide-react";
import { Project, UnitConfig } from "@/types/project";
import { trackConsultationStarted } from "@/lib/posthog-events";
import FreeBuyerBadge from "@/components/trust/FreeBuyerBadge";
import { cn } from "@/lib/utils";

interface ConsultationCTAProps {
  project: Project;
  unitConfig?: UnitConfig;
  variant: 'primary' | 'outline' | 'sticky';
  triggerSource: string;
}

export default function ConsultationCTA({ project, unitConfig, variant, triggerSource }: ConsultationCTAProps) {
  const handleClick = () => {
    trackConsultationStarted({
      projectId: project.id,
      triggerSource
    });
    // This will be handled by the parent or a global state to open the LeadQualificationSheet
    window.dispatchEvent(new CustomEvent('open-qualification-sheet', {
      detail: { project, unitConfig }
    }));
  };

  if (variant === 'primary') {
    return (
      <div className="space-y-3">
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center justify-center gap-2 bg-[var(--primary-strong)] hover:bg-[#AE2E00] text-white font-semibold py-3.5 rounded-[var(--radius-sm)] transition-colors duration-150 shadow-[var(--shadow-primary)]"
        >
          <CalendarDays className="w-4 h-4" aria-hidden="true" />
          <span>Talk to a Property Advisor</span>
        </button>
        <div className="flex justify-center">
          <FreeBuyerBadge variant="inline" />
        </div>
      </div>
    );
  }

  if (variant === 'outline') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="w-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] font-semibold py-3.5 rounded-[var(--radius-sm)] transition-colors duration-150"
      >
        Free Expert Consultation
      </button>
    );
  }

  if (variant === 'sticky') {
    return (
      <div className="space-y-3">
        <div className="flex justify-center">
          <FreeBuyerBadge variant="inline" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleClick}
            className="flex items-center justify-center gap-2 bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--text-primary)] font-semibold py-3 rounded-[var(--radius-sm)] transition-colors duration-150"
          >
            <CalendarDays className="w-4 h-4 text-[var(--primary-strong)]" aria-hidden="true" />
            <span className="text-sm">Talk to Advisor</span>
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('open-ai-modal', { detail: { project } }))}
            className="flex items-center justify-center gap-2 bg-[var(--primary-strong)] hover:bg-[#AE2E00] text-white font-semibold py-3 rounded-[var(--radius-sm)] transition-colors duration-150 shadow-[var(--shadow-primary)]"
          >
            <MessageSquareText className="w-4 h-4" aria-hidden="true" />
            <span className="text-sm">Ask AI</span>
          </button>
        </div>
      </div>
    );
  }

  return null;
}
