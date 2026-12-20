'use client';

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Drawer } from "vaul";
import { MessageSquareText, X, Send, Loader2, Building2 } from "lucide-react";
import QuickQuestions from "./QuickQuestions";
import AIResponse from "./AIResponse";
import { Project } from "@/types/project";
import { trackAIQuestionAsked } from "@/lib/posthog-events";

interface AskAIModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project;
  compareProject?: Project;       // kept for existing callers
  compareProjects?: Project[];    // preferred: up to 4
  initialQuestion?: string;       // asked automatically once when the modal opens
}

export default function AskAIModal({ isOpen, onClose, project, compareProject, compareProjects, initialQuestion }: AskAIModalProps) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [provider, setProvider] = useState<'openai' | 'none'>('none');
  const [isLoading, setIsLoading] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);

  const compareList = compareProjects?.length ? compareProjects : compareProject ? [compareProject] : []

  const handleSubmit = async (q: string) => {
    if (!q.trim() || isLoading) return;
    
    setIsLoading(true);
    setAnswer("");
    trackAIQuestionAsked({ projectId: project.id, questionType: q });

    try {
      const response = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          compareProjectIds: compareList.length ? compareList.slice(0, 4).map((p) => p.id) : undefined,
          question: q
        })
      });

      if (response.status === 429) {
        const { retryAfter } = await response.json().catch(() => ({}))
        const mins = retryAfter ? Math.ceil(retryAfter / 60) : 5
        setAnswer(`You've asked a lot of great questions! Give it ${mins} minute${mins > 1 ? 's' : ''} and try again.`)
        setProvider('none')
        return
      }

      const data = await response.json();
      setAnswer(data.answer);
      setProvider(data.provider);
      if (typeof data.remainingToday === 'number') setRemaining(data.remainingToday);
    } catch {
      setProvider('none');
    } finally {
      setIsLoading(false);
    }
  };

  const autoAsked = useRef(false)
  useEffect(() => {
    if (!isOpen) { autoAsked.current = false; return }
    if (initialQuestion && !autoAsked.current) {
      autoAsked.current = true
      setQuestion(initialQuestion)
      handleSubmit(initialQuestion)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per open; handleSubmit identity is not stable
  }, [isOpen, initialQuestion])

  return (
    <Drawer.Root open={isOpen} onOpenChange={onClose} noBodyStyles preventScrollRestoration>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-black/60 z-50" />
        <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 mt-24 flex flex-col rounded-t-[var(--radius-xl)] bg-[var(--surface)] border-t border-[var(--border)] max-h-[96vh] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]">
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-[var(--border-strong)]" />
          
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-[var(--text-primary)]">
                  <MessageSquareText className="w-5 h-5 text-[var(--primary-strong)]" aria-hidden="true" />
                  <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>AI Decision Assistant</h2>
                </div>
                <p className="text-xs text-[var(--text-muted)]">Grounded in verified project records</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI assistant"
                className="p-2 bg-[var(--surface-raised)] border border-[var(--border)] rounded-[var(--radius-xs)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Context Pill */}
            <div className="flex items-center gap-3 bg-[var(--background)] p-3 rounded-[var(--radius-sm)] border border-[var(--border)]">
              {project.images?.[0] ? (
                <div className="relative w-10 h-10 rounded-[var(--radius-xs)] overflow-hidden flex-shrink-0 border border-[var(--border)]">
                  <Image
                    src={project.images[0]}
                    alt={project.name}
                    fill
                    className="object-cover"
                    sizes="40px"
                  />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] border border-[var(--border)] flex items-center justify-center flex-shrink-0">
                  <Building2 className="w-5 h-5 text-[var(--text-muted)]" aria-hidden="true" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-[var(--text-primary)] truncate">{project.name}</p>
                <p className="text-xs text-[var(--text-muted)] truncate">{project.builderName}</p>
              </div>

            </div>

            <div className="space-y-4">
              <QuickQuestions onSelect={(q) => { setQuestion(q); handleSubmit(q); }} hasCompare={compareList.length > 0} />
              
              <div className="space-y-1.5">
                <label htmlFor="ask-ai-project-question" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Ask about this project
                </label>
                <div className="relative">
                  <input 
                    id="ask-ai-project-question"
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSubmit(question)}
                    placeholder="Ask about pricing, RERA status, or possession..."
                    className="w-full bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] pl-4 pr-12 py-3.5 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25 focus-visible:border-[var(--primary-strong)] transition-colors duration-150"
                  />
                  <button 
                    type="button"
                    onClick={() => handleSubmit(question)}
                    disabled={!question.trim() || isLoading}
                    aria-label="Send question"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-[var(--primary-strong)] text-white rounded-[var(--radius-xs)] hover:bg-[#AE2E00] disabled:opacity-50 transition-colors duration-150"
                  >
                    {isLoading ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>
            </div>

            { (answer || isLoading) && (
              <AIResponse 
                answer={answer} 
                provider={provider} 
                project={project} 
                isLoading={isLoading} 
              />
            )}

            {remaining !== null && (
              <p className="text-xs text-[var(--text-muted)]" role="status">
                {remaining} question{remaining === 1 ? '' : 's'} left today.
              </p>
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
