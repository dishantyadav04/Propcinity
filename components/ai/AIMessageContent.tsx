'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  MapPin,
  PhoneCall,
  Scale,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { formatINR } from '@/lib/finance-calculations';
import { storage, STORAGE_KEYS } from '@/lib/storage';
import { MAX_COMPARE_PROJECTS } from '@/lib/guest-config';
import { toast } from 'sonner';
import type { ReferencedProjectCard } from '@/lib/ai-types';

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedMarkdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; items: string[] } | null = null;

  const flushList = (keyBase: number) => {
    if (!listItems) return;
    const Tag = listItems.ordered ? 'ol' : 'ul';
    blocks.push(
      <Tag
        key={`list-${keyBase}`}
        className={`my-1.5 space-y-1 pl-5 ${listItems.ordered ? 'list-decimal' : 'list-disc'}`}
      >
        {listItems.items.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineBold(item)}
          </li>
        ))}
      </Tag>
    );
    listItems = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      flushList(idx);
      blocks.push(
        <p
          key={`h-${idx}`}
          className="mt-2.5 mb-1 text-sm font-bold text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {renderInlineBold(headingMatch[1])}
        </p>
      );
      return;
    }

    const unorderedMatch = line.match(/^[-*•]\s+(.+)$/);
    if (unorderedMatch) {
      if (listItems && listItems.ordered) flushList(idx);
      if (!listItems) listItems = { ordered: false, items: [] };
      listItems.items.push(unorderedMatch[1]);
      return;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch) {
      if (listItems && !listItems.ordered) flushList(idx);
      if (!listItems) listItems = { ordered: true, items: [] };
      listItems.items.push(orderedMatch[1]);
      return;
    }

    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="my-1 leading-relaxed">
        {renderInlineBold(line)}
      </p>
    );
  });

  flushList(lines.length);
  return <div className="space-y-0.5">{blocks}</div>;
}

function MiniProjectCard({ card }: { card: ReferencedProjectCard }) {
  const [shortlisted, setShortlisted] = useState(() =>
    typeof window !== 'undefined'
      ? storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []).includes(card.id)
      : false
  );
  const [comparing, setComparing] = useState(() =>
    typeof window !== 'undefined'
      ? storage.get<{ id: string }[]>(STORAGE_KEYS.COMPARE_ITEMS, []).some((p) => p.id === card.id)
      : false
  );

  const toggleShortlist = () => {
    const cur = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);
    const exists = cur.includes(card.id);
    const next = exists ? cur.filter((id) => id !== card.id) : [...cur, card.id];
    storage.set(STORAGE_KEYS.CURATED_IDS, next);
    setShortlisted(!exists);
    window.dispatchEvent(new Event('curatedUpdated'));
    toast(exists ? `Removed ${card.name} from shortlist` : `Saved ${card.name} to shortlist`);
  };

  const toggleCompare = () => {
    const cur = storage.get<Record<string, unknown>[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
    const exists = cur.some((p) => p.id === card.id);
    if (!exists && cur.length >= MAX_COMPARE_PROJECTS) {
      toast.error(`You can compare up to ${MAX_COMPARE_PROJECTS} projects`);
      return;
    }
    const next = exists
      ? cur.filter((p) => p.id !== card.id)
      : [
          ...cur,
          {
            id: card.id,
            slug: card.slug,
            name: card.name,
            location: card.location,
            city: card.city,
            builderName: card.builderName,
            reraStatus: card.reraStatus,
            possessionDate: card.possessionDate,
            litigation: card.litigation,
            unitConfigs: card.minPrice ? [{ id: `${card.id}-min`, type: card.bhkSummary, price: card.minPrice, area: 0, pricePerSqFt: 0 }] : [],
            images: [],
          },
        ];
    storage.set(STORAGE_KEYS.COMPARE_ITEMS, next);
    setComparing(!exists);
    window.dispatchEvent(new Event('compareUpdated'));
    toast(exists ? `Removed ${card.name} from compare` : `Added ${card.name} to compare`);
  };

  return (
    <div className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--background)] p-3 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            href={`/projects/${card.slug}`}
            className="text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:text-[var(--primary-strong)] transition-colors line-clamp-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {card.name}
          </Link>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{card.location}, {card.city}</span>
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-xs font-bold text-[var(--text-primary)]">
            {card.minPrice ? formatINR(card.minPrice) : 'Price on request'}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">{card.bhkSummary}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {card.reraStatus === 'registered' && (
          <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--success)]/30 bg-[var(--success-light)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--success)]">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" /> RERA verified
          </span>
        )}
        {card.litigation && (
          <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--warning)]/30 bg-[var(--warning-light)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warning)]">
            <TriangleAlert className="h-3 w-3" aria-hidden="true" /> Litigation noted
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border)]">
        <Link
          href={`/projects/${card.slug}`}
          className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-inverse)] hover:bg-[var(--primary-strong)] transition-colors"
        >
          <span>View dossier</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={toggleShortlist}
          aria-pressed={shortlisted}
          className={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            shortlisted
              ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
              : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Bookmark className={`h-3 w-3 ${shortlisted ? 'fill-current' : ''}`} aria-hidden="true" />
          <span>{shortlisted ? 'Shortlisted' : 'Shortlist'}</span>
        </button>
        <button
          type="button"
          onClick={toggleCompare}
          aria-pressed={comparing}
          className={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            comparing
              ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
              : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Scale className="h-3 w-3" aria-hidden="true" />
          <span>{comparing ? 'In compare' : 'Compare'}</span>
        </button>
      </div>
    </div>
  );
}

export default function AIMessageContent({
  content,
  referencedProjects,
  isStreaming,
  showActions,
  onTalkHuman,
}: {
  content: string;
  referencedProjects?: ReferencedProjectCard[];
  isStreaming?: boolean;
  showActions?: boolean;
  onTalkHuman: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Could not copy answer');
    }
  };

  return (
    <div className="space-y-3">
      <div className="text-sm leading-relaxed text-[var(--text-primary)]">
        <FormattedMarkdown text={content} />
        {isStreaming && (
          <span
            aria-hidden="true"
            className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-[var(--primary-strong)] align-middle"
          />
        )}
      </div>

      {/* Referenced inline project cards */}
      {referencedProjects && referencedProjects.length > 0 && !isStreaming && (
        <div className="space-y-2 pt-2 border-t border-[var(--border)]">
          <p className="text-[11px] font-semibold text-[var(--text-muted)]">
            Referenced Pune projects
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {referencedProjects.map((card) => (
              <MiniProjectCard key={card.id} card={card} />
            ))}
          </div>
        </div>
      )}

      {/* Subtle Copy + Human Advisor action footer */}
      {showActions && !isStreaming && content.trim().length > 0 && (
        <div className="flex flex-wrap items-center gap-3 pt-1.5 border-t border-[var(--border)]/70">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-7 cursor-pointer items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            {copied ? <Check className="h-3 w-3 text-[var(--success)]" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy answer'}</span>
          </button>
          <button
            type="button"
            onClick={onTalkHuman}
            className="inline-flex min-h-7 cursor-pointer items-center gap-1 text-[11px] font-semibold text-[var(--primary-strong)] hover:underline"
          >
            <PhoneCall className="h-3 w-3" aria-hidden="true" />
            <span>Discuss with a human advisor</span>
          </button>
        </div>
      )}
    </div>
  );
}
