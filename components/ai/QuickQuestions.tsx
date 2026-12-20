'use client';

interface QuickQuestionsProps {
  onSelect: (q: string) => void;
  hasCompare?: boolean;
}

export default function QuickQuestions({ onSelect, hasCompare = false }: QuickQuestionsProps) {
  const questions = [
    "Is this safe?",
    "Is it overpriced?",
    "Investment potential?",
    "Biggest risks?",
    "Should I buy now?",
    ...(hasCompare ? ["Compare these two"] : [])
  ];

  return (
    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
      {questions.map((q) => (
        <button
          key={q}
          type="button"
          onClick={() => onSelect(q)}
          className="flex-shrink-0 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-xs)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] transition-colors duration-150 whitespace-nowrap"
        >
          {q}
        </button>
      ))}
    </div>
  );
}
