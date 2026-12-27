'use client';

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import SectionContainer from "@/components/layout/SectionContainer";
import {
  Send, Bot, User, MessageSquareText, Compass, Loader2, MessageSquare,
  X, RotateCcw, Building2, MapPin, ShieldCheck, TriangleAlert, PhoneCall,
  SlidersHorizontal, Bookmark
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { useGuestMode } from "@/hooks/useGuestMode";
import { createResourceCache } from "@/lib/client-cache";
import CallbackRequestSheet from "@/components/conversion/CallbackRequestSheet";
import AIMessageContent from "@/components/ai/AIMessageContent";
import { formatINR } from "@/lib/finance-calculations";
import type { ReferencedProjectCard } from "@/lib/ai-types";
import type { UserIntent } from "@/types/user";
import { mergeServerMessages, sanitizeChatHistory } from "@/lib/ai-history";
import { toast } from "sonner";

interface Message {
  role: 'user' | 'assistant';
  content: string;
  error?: boolean;
  retryQuestion?: string;
  isStreaming?: boolean;
  referencedProjects?: ReferencedProjectCard[];
  followUps?: string[];
}

interface AIChatCacheData {
  messages: Message[];
  remaining: number;
  dailyLimit: number;
  hasStartedChat: boolean;
}

// ─── Constants & Caching ────────────────────────────────────────────────────────
const DEFAULT_DAILY_LIMIT = 10;
const CHAT_STORAGE_KEY = 'propcinity_ai_chat_cache';

const aiChatResourceCache = createResourceCache<AIChatCacheData>('ai-chat:data', 10 * 60 * 1000);

const WELCOME_MESSAGE: Message = {
  role: 'assistant',
  content:
    "Hi! I'm your Propcinity Advisor. I have verified RERA data on residential projects across Pune. Ask me anything: which areas suit your budget, builder track records, or how your shortlisted projects stack up.",
};

function getInitialChatData(): AIChatCacheData {
  const cached = aiChatResourceCache.get();
  if (cached && Array.isArray(cached.messages) && cached.messages.length > 0) {
    return cached;
  }
  const stored = storage.get<AIChatCacheData | null>(CHAT_STORAGE_KEY, null);
  if (stored && Array.isArray(stored.messages) && stored.messages.length > 0) {
    aiChatResourceCache.set(stored);
    return {
      ...stored,
      dailyLimit: typeof stored.dailyLimit === 'number' ? stored.dailyLimit : DEFAULT_DAILY_LIMIT,
    };
  }
  return {
    messages: [WELCOME_MESSAGE],
    remaining: DEFAULT_DAILY_LIMIT,
    dailyLimit: DEFAULT_DAILY_LIMIT,
    hasStartedChat: false,
  };
}

// ─── Guest Preview + Unlock Screen UI ───────────────────────────────────────────
const GUEST_SAMPLE_QA = [
  {
    q: 'Compare Baner vs Wakad for a ₹1.2 Cr 3 BHK with under 20 min Hinjawadi commute',
    a: 'Wakad offers more ready-to-move and near-possession 3 BHK stock around ₹8,800–₹9,400/sq ft (zero GST on OC projects), while Baner commands ₹9,800–₹11,200/sq ft with newer high-rise clubhouses. Always check carpet-area efficiency and MahaRERA expiry date before comparing headline prices.',
  },
  {
    q: 'What should I verify on MahaRERA before paying a booking token?',
    a: 'Inspect 4 records: (1) Registration validity & revised possession date, (2) Commencement Certificate (CC) up to your floor, (3) Separate 70% escrow bank account details, and (4) Any open buyer complaints or land litigation.',
  },
];

function GuestLockScreen({
  isOnboardingPending,
  onTalkHuman,
}: {
  isOnboardingPending?: boolean;
  onTalkHuman: () => void;
}) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const sample = GUEST_SAMPLE_QA[selectedIdx];

  return (
    <div className="flex flex-col flex-1 overflow-y-auto px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-2xl space-y-6 my-auto">
        <div className="text-center space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/25 bg-[var(--primary-light)] px-2.5 py-1 text-xs font-semibold text-[var(--primary-strong)]">
            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
            Propcinity AI Advisor · Sample preview
          </span>
          <h2
            className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {isOnboardingPending ? 'Finish your brief to personalize AI advice' : 'Ask RERA-backed Pune property questions'}
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-lg mx-auto">
            Preview how our AI Advisor breaks down localities, RERA checks, and total ownership trade-offs — then create a free account for personalized daily consultations.
          </p>
        </div>

        <div className="rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-sm)] overflow-hidden">
          <div className="flex flex-wrap gap-2 border-b border-[var(--border)] bg-[var(--background)] p-3">
            {GUEST_SAMPLE_QA.map((item, i) => (
              <button
                key={item.q}
                type="button"
                aria-pressed={selectedIdx === i}
                onClick={() => setSelectedIdx(i)}
                className={`min-h-9 cursor-pointer rounded-[var(--radius-xs)] border px-3 py-1.5 text-left text-xs font-semibold transition-colors ${
                  selectedIdx === i
                    ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-[var(--text-inverse)]'
                    : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Sample {i + 1}: {item.q.slice(0, 42)}...
              </button>
            ))}
          </div>
          <div className="space-y-3 p-4 sm:p-5 text-sm">
            <div className="ml-auto max-w-[85%] rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-3.5 py-2.5 text-white font-medium">
              {sample.q}
            </div>
            <div className="max-w-[92%] rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-[var(--text-primary)] leading-relaxed">
              <p className="mb-1 text-[11px] font-semibold text-[var(--text-muted)]">Sample Advisor response</p>
              {sample.a}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
          {isOnboardingPending ? (
            <Link
              href="/brief"
              className="min-h-11 inline-flex items-center justify-center px-6 py-2.5 bg-[var(--primary-strong)] text-white text-sm font-semibold rounded-[var(--radius-sm)] hover:bg-[var(--primary-hover)] transition-colors shadow-[var(--shadow-primary)]"
            >
              Complete 60s Buyer Brief
            </Link>
          ) : (
            <>
              <Link
                href="/auth/signup?next=/ai-chat"
                className="min-h-11 inline-flex items-center justify-center px-6 py-2.5 bg-[var(--primary-strong)] text-white text-sm font-semibold rounded-[var(--radius-sm)] hover:bg-[var(--primary-hover)] transition-colors shadow-[var(--shadow-primary)]"
              >
                Create free account
              </Link>
              <button
                type="button"
                onClick={onTalkHuman}
                className="min-h-11 inline-flex items-center justify-center px-5 py-2.5 bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--text-primary)] text-sm font-semibold rounded-[var(--radius-sm)] hover:border-[var(--text-primary)] transition-colors"
              >
                Talk to a Pune human advisor
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function AIChatPage() {
  const { isGuest, isChecking, isOnboardingPending } = useGuestMode();

  const [initialData] = useState<AIChatCacheData>(() => getInitialChatData());

  const [messages, setMessages] = useState<Message[]>(initialData.messages);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [remaining, setRemaining] = useState(initialData.remaining);
  const [dailyLimit, setDailyLimit] = useState(initialData.dailyLimit);
  const [hasStartedChat, setHasStartedChat] = useState(initialData.hasStartedChat);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showCallbackSheet, setShowCallbackSheet] = useState(false);
  const [isSyncing, setIsSyncing] = useState(true);
  const [includeShortlist, setIncludeShortlist] = useState(true);
  const [userIntent, setUserIntent] = useState<UserIntent | null>(null);
  const [shortlistIds, setShortlistIds] = useState<string[]>([]);
  const [animateMessages, setAnimateMessages] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const clearDialogRef = useRef<HTMLDivElement>(null);
  const shouldAutoScroll = useRef(true);
  const dailyLimitRef = useRef(initialData.dailyLimit);
  const messagesRef = useRef<Message[]>(initialData.messages);
  const hasSyncedRef = useRef(false);
  const hasLocalMutationRef = useRef(false);
  const isSendingRef = useRef(false);

  useEffect(() => {
    if (!isChecking) {
      void Promise.resolve().then(() => setAnimateMessages(true));
    }
  }, [isChecking]);

  // Read buyer brief & shortlist context safely via microtask so React 19 lint stays clean
  useEffect(() => {
    let active = true;
    const readContext = () => {
      if (!active) return;
      setUserIntent(storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null));
      const curated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);
      const saved = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, []);
      setShortlistIds(Array.from(new Set([...curated, ...saved])));
      const queryPrompt = new URLSearchParams(window.location.search).get('q')?.trim();
      if (queryPrompt) {
        setInput((prev) => prev || queryPrompt);
      }
    };
    void Promise.resolve().then(readContext);
    window.addEventListener('curatedUpdated', readContext);
    window.addEventListener('propcinity:intent-updated', readContext);
    return () => {
      active = false;
      window.removeEventListener('curatedUpdated', readContext);
      window.removeEventListener('propcinity:intent-updated', readContext);
    };
  }, []);

  const updateCache = useCallback((msgs: Message[], rem: number, limit?: number) => {
    const nextLimit = typeof limit === 'number' && limit > 0 ? limit : dailyLimitRef.current;
    dailyLimitRef.current = nextLimit;
    messagesRef.current = msgs;
    const hasStarted = msgs.length > 1;
    setMessages(msgs);
    setRemaining(rem);
    setDailyLimit(nextLimit);
    setHasStartedChat(hasStarted);
    const cacheData: AIChatCacheData = {
      messages: msgs.filter((m) => !m.isStreaming),
      remaining: rem,
      dailyLimit: nextLimit,
      hasStartedChat: hasStarted,
    };
    aiChatResourceCache.set(cacheData);
    storage.set(CHAT_STORAGE_KEY, cacheData);
  }, []);

  // Sync remaining count, dailyLimit & messages from server once after auth resolves
  useEffect(() => {
    if (isChecking || isGuest) {
      void Promise.resolve().then(() => setIsSyncing(false));
      return;
    }
    if (hasSyncedRef.current) return;
    hasSyncedRef.current = true;

    let cancelled = false;

    (async () => {
      try {
        const res = await fetch('/api/ai/ask');
        const data = await res.json();
        if (cancelled) return;

        const serverLimit = typeof data.dailyLimit === 'number' ? data.dailyLimit : DEFAULT_DAILY_LIMIT;
        dailyLimitRef.current = serverLimit;
        setDailyLimit(serverLimit);
        if (typeof data.remainingToday === 'number') {
          setRemaining(data.remainingToday);
        }

        // Never clobber an active stream or newer user turns sent before initial sync returned
        if (isSendingRef.current || hasLocalMutationRef.current) return;

        if (Array.isArray(data.messages) && data.messages.length > 0) {
          const serverMsgs: Message[] = data.messages.map((m: { role: 'user' | 'assistant'; content: string }) => ({
            role: m.role,
            content: m.content,
          }));
          const mergedMsgs = mergeServerMessages(serverMsgs, messagesRef.current);
          updateCache(
            mergedMsgs,
            typeof data.remainingToday === 'number' ? data.remainingToday : serverLimit,
            serverLimit
          );
        }
      } catch {
        // Network hiccup — cached state remains visible
      } finally {
        if (!cancelled) setIsSyncing(false);
      }
    })();

    return () => { cancelled = true };
  }, [isChecking, isGuest, updateCache]);

  // Smart scroll
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (shouldAutoScroll.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldAutoScroll.current = distanceFromBottom < 150;
  }, []);

  // Auto-grow textarea cleanly without inner scrolling until max height is exceeded
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    if (!input) {
      el.style.overflowY = 'hidden';
      el.scrollTop = 0;
      return;
    }
    const nextHeight = Math.min(el.scrollHeight, 120);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 120 ? 'auto' : 'hidden';
  }, [input]);

  // Focus trap for Clear confirmation dialog
  useEffect(() => {
    if (!showClearConfirm) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusables = () => {
      const dialog = clearDialogRef.current;
      if (!dialog) return [] as HTMLElement[];
      return Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      );
    };
    focusables()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowClearConfirm(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus();
    };
  }, [showClearConfirm]);

  // Dynamic starter prompts tailored to the buyer's brief and shortlist
  const starterPrompts = useMemo(() => {
    const prompts: { icon: typeof MapPin; text: string }[] = [];
    const primaryLoc = userIntent?.subLocations?.[0] || userIntent?.city || 'Baner';
    const bhk = userIntent?.bhkType?.[0] || '3 BHK';
    const maxB = userIntent?.budget?.max && Number.isFinite(userIntent.budget.max) && userIntent.budget.max > 0
      ? formatINR(userIntent.budget.max)
      : '₹1.2 Cr';

    if (shortlistIds.length >= 2) {
      prompts.push({
        icon: Bookmark,
        text: `Compare my ${shortlistIds.length} shortlisted projects on pros, cons, and possession timeline`,
      });
    } else {
      prompts.push({
        icon: MapPin,
        text: `Which projects in ${primaryLoc} offer the best value for ${bhk} under ${maxB}?`,
      });
    }

    prompts.push(
      { icon: Building2, text: 'Which Pune projects have MahaRERA registration and clear possession timelines?' },
      { icon: ShieldCheck, text: 'What MahaRERA checks should I verify before paying a booking token?' },
      { icon: Compass, text: 'Compare Baner vs Wakad vs Kharadi for livability and long-term appreciation' },
    );

    return prompts.slice(0, 4);
  }, [userIntent, shortlistIds.length]);

  const briefSummaryLabel = useMemo(() => {
    const parts: string[] = [];
    if (userIntent?.bhkType?.length) parts.push(userIntent.bhkType.slice(0, 2).join(', '));
    if (userIntent?.budget?.max && Number.isFinite(userIntent.budget.max) && userIntent.budget.max > 0) {
      parts.push(`Up to ${formatINR(userIntent.budget.max)}`);
    }
    if (userIntent?.subLocations?.length) {
      parts.push(userIntent.subLocations.slice(0, 2).join(', '));
    } else if (userIntent?.city) {
      parts.push(userIntent.city);
    }
    return parts.join(' · ');
  }, [userIntent]);

  const isLimitReached = remaining <= 0;

  const requestAnswer = async (questionText: string, baseMsgs: Message[]) => {
    hasLocalMutationRef.current = true;
    isSendingRef.current = true;
    setIsLoading(true);
    shouldAutoScroll.current = true;

    const fail = (content: string) => {
      updateCache(
        [...baseMsgs, { role: 'assistant' as const, content, error: true, retryQuestion: questionText }],
        remaining
      );
    };

    try {
      const intent = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null);
      const userContext = intent
        ? {
            location: intent.subLocations?.[0] || intent.city || intent.location || undefined,
            budget:
              typeof intent.budget?.max === 'number' && Number.isFinite(intent.budget.max) && intent.budget.max > 0
                ? intent.budget.max
                : undefined,
            bhk: Array.isArray(intent.bhkType) ? intent.bhkType.join(', ') : undefined,
          }
        : undefined;

      // Send last 4 clean conversation turns — stripping refused turns so an earlier
      // off-topic or security probe never poisons follow-up real estate questions.
      const history = sanitizeChatHistory(
        baseMsgs
          .slice(0, -1) // exclude the user turn we're sending as `question`
          .filter((m) => !m.error && m.content !== WELCOME_MESSAGE.content)
          .map((m) => ({ role: m.role, content: m.content })),
        4
      );

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const validShortlist = includeShortlist
        ? shortlistIds.filter((id) => uuidRegex.test(id)).slice(0, 6)
        : undefined;

      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: questionText,
          userContext,
          history,
          shortlistProjectIds: validShortlist?.length ? validShortlist : undefined,
          stream: true,
        }),
      });

      const contentType = res.headers.get('content-type') || '';

      // Streamed NDJSON response path
      if (res.ok && contentType.includes('application/x-ndjson') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamedText = '';
        let finalRemaining = remaining;
        let finalLimit = dailyLimitRef.current;
        let referencedProjects: ReferencedProjectCard[] | undefined;
        let followUps: string[] | undefined;
        let streamError: string | null = null;

        const processLine = (line: string) => {
          if (!line.trim()) return;
          try {
            const evt = JSON.parse(line) as {
              type: 'delta' | 'done' | 'error';
              text?: string;
              error?: string;
              remainingToday?: number;
              dailyLimit?: number;
              referencedProjects?: ReferencedProjectCard[];
              followUps?: string[];
            };

            if (evt.type === 'delta' && evt.text) {
              streamedText += evt.text;
              setMessages([
                ...baseMsgs,
                { role: 'assistant', content: streamedText, isStreaming: true },
              ]);
            } else if (evt.type === 'done') {
              if (typeof evt.remainingToday === 'number') finalRemaining = evt.remainingToday;
              if (typeof evt.dailyLimit === 'number') finalLimit = evt.dailyLimit;
              referencedProjects = evt.referencedProjects;
              followUps = evt.followUps;
            } else if (evt.type === 'error') {
              streamError = evt.error || 'The AI assistant is temporarily unavailable.';
            }
          } catch {
            // Ignore malformed partial chunk
          }
        };

        // Mount live streaming assistant bubble immediately
        setMessages([...baseMsgs, { role: 'assistant', content: '', isStreaming: true }]);

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) processLine(line);
        }

        // Flush any trailing UTF-8 bytes or final NDJSON line without trailing newline
        buffer += decoder.decode();
        if (buffer.trim()) {
          for (const line of buffer.split('\n')) processLine(line);
        }

        if (streamError && !streamedText.trim()) {
          fail(streamError);
          return;
        }

        const assistantContent =
          streamedText.trim() ||
          "I don't have enough information to answer that. Try asking about specific projects, locations, or budgets.";

        updateCache(
          [
            ...baseMsgs,
            {
              role: 'assistant',
              content: assistantContent,
              referencedProjects,
              followUps,
            },
          ],
          finalRemaining,
          finalLimit
        );
        return;
      }

      // Standard JSON response / error fallback
      const data = await res.json().catch(() => ({}));

      if (res.status === 429) {
        if (data?.code === 'daily_limit') {
          updateCache(
            [...baseMsgs, { role: 'assistant' as const, content: data.error }],
            0,
            typeof data.dailyLimit === 'number' ? data.dailyLimit : dailyLimitRef.current
          );
        } else {
          fail("You've sent too many messages. Please wait a moment before asking again.");
        }
        return;
      }

      if (data.error && data.error !== 'Project not found') {
        fail(data.error);
        return;
      }

      const assistantContent =
        data.answer ||
        "I don't have enough information to answer that. Try asking about specific projects, locations, or budgets.";
      const finalMsgs: Message[] = [
        ...baseMsgs,
        {
          role: 'assistant',
          content: assistantContent,
          referencedProjects: data.referencedProjects,
          followUps: data.followUps,
        },
      ];
      const newRem = typeof data.remainingToday === 'number' ? data.remainingToday : remaining;
      updateCache(finalMsgs, newRem, typeof data.dailyLimit === 'number' ? data.dailyLimit : dailyLimitRef.current);
    } catch {
      fail("I'm having trouble connecting right now. Please try again in a moment.");
    } finally {
      isSendingRef.current = false;
      setIsLoading(false);
    }
  };

  const sendQuestion = async (questionText: string) => {
    if (!questionText.trim() || isLoading || isLimitReached || isGuest) return;
    const userMsg = questionText.trim();
    setInput("");
    const updatedUserMsgs = [...messages, { role: 'user' as const, content: userMsg }];
    updateCache(updatedUserMsgs, remaining);
    await requestAnswer(userMsg, updatedUserMsgs);
  };

  const retryQuestion = async (errorIndex: number) => {
    const failed = messages[errorIndex];
    if (!failed?.retryQuestion || isLoading || isLimitReached || isGuest) return;
    const withoutError = messages.filter((_, i) => i !== errorIndex);
    updateCache(withoutError, remaining);
    await requestAnswer(failed.retryQuestion, withoutError);
  };

  const handleClearChat = async () => {
    const previousMsgs = messages;
    setShowClearConfirm(false);
    hasLocalMutationRef.current = true;
    try {
      const res = await fetch('/api/ai/ask', { method: 'DELETE' });
      if (!res.ok) throw new Error('delete failed');
      updateCache([WELCOME_MESSAGE], remaining);
    } catch {
      updateCache(previousMsgs, remaining);
      toast.error('Could not clear your chat history. Please try again.');
    }
  };

  const lastMessage = messages[messages.length - 1];
  const activeFollowUps =
    !isLoading && lastMessage?.role === 'assistant' && !lastMessage.error && lastMessage.followUps?.length
      ? lastMessage.followUps
      : [];

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden bg-[var(--background)]">
      {isChecking ? (
        <div className="flex items-center justify-center flex-1">
          <Loader2 className="w-6 h-6 animate-spin motion-reduce:animate-none text-[var(--text-muted)]" aria-hidden="true" />
        </div>
      ) : isGuest ? (
        <div className="flex flex-col flex-1 min-h-0 overflow-y-auto">
          <div className="flex-shrink-0 bg-[var(--surface)] border-b border-[var(--border)] py-5">
            <SectionContainer wide>
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[var(--primary-strong)] text-xs font-semibold">
                  <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>AI Advisor</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                  Ask Propcinity&apos;s AI about Pune properties
                </h1>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  Get honest, data-backed answers using RERA records with zero sales pitch.
                </p>
              </div>
            </SectionContainer>
          </div>
          <GuestLockScreen
            isOnboardingPending={isOnboardingPending}
            onTalkHuman={() => setShowCallbackSheet(true)}
          />
        </div>
      ) : (
        <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden">
          {/* Sub-Header Bar with Always-Available Human Advisor Escalation & Synced Quota */}
          <div className="flex-shrink-0 bg-[var(--surface)] border-b border-[var(--border)] px-3 py-2 sm:px-4 z-10">
            <SectionContainer wide className="p-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquareText className="w-4 h-4 text-[var(--primary-strong)] flex-shrink-0" aria-hidden="true" />
                  <h1 className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate" style={{ fontFamily: 'var(--font-display)' }}>
                    Propcinity AI Advisor
                  </h1>
                  <span className="text-xs text-[var(--text-muted)] hidden sm:inline">RERA verified</span>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowCallbackSheet(true)}
                    className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] transition-colors"
                  >
                    <PhoneCall className="w-3 h-3 text-[var(--primary-strong)]" aria-hidden="true" />
                    <span className="hidden xs:inline">Talk to human</span>
                    <span className="xs:hidden">Advisor</span>
                  </button>

                  {hasStartedChat && (
                    <button
                      type="button"
                      onClick={() => setShowClearConfirm(true)}
                      aria-label="Clear chat history"
                      className="inline-flex min-h-8 min-w-8 items-center justify-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--primary-strong)] rounded-[var(--radius-xs)] border border-transparent hover:border-[var(--border)] transition-colors duration-150"
                      title="Clear chat history"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}

                  <div
                    className={`flex items-center gap-1 px-2 py-1 rounded-[var(--radius-xs)] border text-xs font-semibold ${
                      remaining <= 1
                        ? 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]'
                        : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                    }`}
                    role="status"
                    aria-live="polite"
                  >
                    <MessageSquare className="w-3 h-3" aria-hidden="true" />
                    <span className="font-mono">
                      {isLimitReached ? 'Limit reached' : `${remaining}/${dailyLimit} left`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Active Brief & Shortlist Context Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)]/70 pt-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-2 text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                    <SlidersHorizontal className="h-3 w-3 text-[var(--primary-strong)]" aria-hidden="true" />
                    Brief:
                  </span>
                  <span>{briefSummaryLabel || 'Not set yet'}</span>
                  <Link href="/brief" className="font-semibold text-[var(--primary-strong)] hover:underline">
                    {briefSummaryLabel ? 'Edit' : 'Set 60s brief'}
                  </Link>
                </div>

                {shortlistIds.length > 0 && (
                  <button
                    type="button"
                    aria-pressed={includeShortlist}
                    onClick={() => setIncludeShortlist((v) => !v)}
                    className={`inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                      includeShortlist
                        ? 'border-[var(--primary-strong)]/40 bg-[var(--primary-light)] text-[var(--primary-strong)]'
                        : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-muted)]'
                    }`}
                  >
                    <Bookmark className={`h-3 w-3 ${includeShortlist ? 'fill-current' : ''}`} aria-hidden="true" />
                    <span>Shortlist context ({shortlistIds.length}) {includeShortlist ? 'ON' : 'OFF'}</span>
                  </button>
                )}
              </div>
            </SectionContainer>
          </div>

          {/* Scrollable Messages Container */}
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            role="log"
            aria-live="polite"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[var(--background)] px-4 py-4 sm:px-6 flex flex-col"
          >
            <SectionContainer wide className="p-0 max-w-4xl mx-auto space-y-3.5 w-full">
              {messages.map((m, i) => (
                <motion.div
                  initial={animateMessages ? { opacity: 0, y: 8 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  key={i}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[92%] sm:max-w-[82%] flex gap-2.5 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                    <div
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-[var(--radius-xs)] flex-shrink-0 flex items-center justify-center text-xs border ${
                        m.role === 'user'
                          ? 'bg-[var(--primary-strong)] border-[var(--primary-strong)] text-white'
                          : 'bg-[var(--surface-dark)] border-[var(--surface-dark)] text-[var(--text-inverse)]'
                      }`}
                    >
                      {m.role === 'user' ? <User className="w-4 h-4" aria-hidden="true" /> : <Bot className="w-4 h-4" aria-hidden="true" />}
                    </div>

                    <div
                      className={`px-3.5 py-2.5 text-sm leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-[var(--primary-strong)] text-white rounded-[var(--radius)] rounded-tr-[var(--radius-xs)] font-medium whitespace-pre-wrap'
                          : m.error
                            ? 'bg-[var(--danger-light)] border border-[var(--danger)]/35 text-[var(--text-primary)] rounded-[var(--radius)] rounded-tl-[var(--radius-xs)]'
                            : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)] shadow-[var(--shadow-sm)] rounded-[var(--radius)] rounded-tl-[var(--radius-xs)]'
                      }`}
                    >
                      {m.role === 'user' ? (
                        m.content
                      ) : m.error ? (
                        <div>
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--danger)]">
                            <TriangleAlert className="w-3.5 h-3.5" aria-hidden="true" />
                            Couldn&apos;t get an answer
                          </p>
                          <p className="mt-1 whitespace-pre-wrap">{m.content}</p>
                          <button
                            type="button"
                            onClick={() => retryQuestion(i)}
                            disabled={isLoading || isLimitReached}
                            className="mt-2 inline-flex min-h-8 items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--danger)] border border-[var(--danger)]/40 hover:bg-[var(--danger-light)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            Retry
                          </button>
                        </div>
                      ) : (
                        <AIMessageContent
                          content={m.content}
                          referencedProjects={m.referencedProjects}
                          isStreaming={m.isStreaming}
                          showActions={i > 0}
                          onTalkHuman={() => setShowCallbackSheet(true)}
                        />
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}

              {/* Syncing indicator */}
              {isSyncing && !isLoading && messages.length <= 1 && (
                <div className="flex justify-center py-2">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    <span>Syncing your chat...</span>
                  </div>
                </div>
              )}

              {/* Initial waiting indicator before first streamed token arrives */}
              {isLoading && !messages[messages.length - 1]?.isStreaming && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
                  <div className="flex gap-2.5 max-w-[88%] sm:max-w-[78%]">
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-[var(--radius-xs)] flex-shrink-0 flex items-center justify-center bg-[var(--surface-dark)] text-[var(--text-inverse)] border border-[var(--surface-dark)]">
                      <Bot className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="px-4 py-3 rounded-[var(--radius)] rounded-tl-[var(--radius-xs)] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-sm)] flex items-center gap-2.5">
                      <Loader2 className="w-3.5 h-3.5 text-[var(--primary-strong)] animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      <span className="text-xs text-[var(--text-secondary)] font-medium">Searching verified Pune project data...</span>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* 1-tap contextual follow-up chips after latest answer */}
              {activeFollowUps.length > 0 && !isLimitReached && (
                <div className="pl-10 flex flex-wrap gap-2 pt-1">
                  {activeFollowUps.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendQuestion(prompt)}
                      className="min-h-9 cursor-pointer rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-left text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {/* Limit reached banner */}
              {isLimitReached && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-center px-2 py-2">
                  <div className="w-full max-w-sm bg-[var(--warning-light)] border border-[var(--warning)]/30 rounded-[var(--radius)] p-4 text-center">
                    <p className="text-xs font-bold text-[var(--text-primary)]">Daily limit reached</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      You&apos;ve used today&apos;s {dailyLimit} AI questions. Your limit resets tomorrow.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowCallbackSheet(true)}
                      className="mt-3 inline-flex min-h-10 items-center gap-1.5 px-4 py-2 bg-[var(--primary-strong)] text-white text-xs font-semibold rounded-[var(--radius-xs)] hover:bg-[var(--primary-hover)] transition-colors duration-150"
                    >
                      Talk to a Pune Expert
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Dynamic Personalized Starter Prompt Cards */}
              {!hasStartedChat && messages.length <= 1 && !isLimitReached && (
                <div className="pt-2">
                  <div className="text-xs font-semibold text-[var(--text-muted)] mb-2.5 flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-[var(--primary-strong)]" aria-hidden="true" />
                    <span>Suggested for your brief</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {starterPrompts.map((p, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => sendQuestion(p.text)}
                        className="flex min-h-12 items-start gap-2.5 p-3.5 text-left bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-sm)] rounded-[var(--radius-sm)] transition-colors duration-150 group"
                      >
                        <p.icon className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--primary-strong)] transition-colors duration-150 flex-shrink-0 mt-0.5" aria-hidden="true" />
                        <span className="text-xs font-semibold text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] leading-snug">
                          {p.text}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </SectionContainer>
          </div>

          {/* Fixed Composer Bar */}
          <div className="flex-shrink-0 bg-[var(--surface)] border-t border-[var(--border)] px-4 py-3 sm:px-6">
            <SectionContainer wide className="p-0 max-w-4xl mx-auto">
              <div className="flex gap-2.5 items-end">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendQuestion(input);
                    }
                  }}
                  disabled={isLoading || isLimitReached}
                  placeholder={
                    isLimitReached
                      ? "Daily limit reached — resets tomorrow"
                      : "Ask about Pune projects or RERA..."
                  }
                  rows={1}
                  aria-label="Ask Propcinity AI a question"
                  className="flex-1 min-w-0 min-h-11 resize-none overflow-hidden [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden px-3.5 py-2.5 text-base sm:text-sm leading-snug bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] placeholder:truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25 focus-visible:border-[var(--primary-strong)] focus:bg-[var(--surface)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150"
                  style={{ maxHeight: '120px' }}
                />
                <button
                  type="button"
                  onClick={() => sendQuestion(input)}
                  disabled={!input.trim() || isLoading || isLimitReached}
                  aria-label="Send question"
                  className="flex-shrink-0 w-11 h-11 bg-[var(--primary-strong)] text-white rounded-[var(--radius-sm)] flex items-center justify-center hover:bg-[var(--primary-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-[var(--text-muted)]">
                AI answers use Propcinity&apos;s project data and can be wrong. Check RERA &amp; unit details before deciding; this isn&apos;t legal or financial advice.
              </p>
            </SectionContainer>
          </div>
        </div>
      )}

      {/* Clear history confirmation modal */}
      <AnimatePresence>
        {showClearConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4"
            onClick={() => setShowClearConfirm(false)}
          >
            <motion.div
              ref={clearDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="clear-chat-title"
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-[var(--surface)] rounded-[var(--radius)] p-6 max-w-sm w-full shadow-[var(--shadow-lg)] border border-[var(--border-strong)]"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 id="clear-chat-title" className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                  Start a new chat?
                </h3>
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  aria-label="Close dialog"
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-[var(--radius-xs)] transition-colors duration-150"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <p className="text-sm text-[var(--text-secondary)] mb-6 leading-relaxed">
                This clears your current AI conversation. Your daily question count will not reset.
              </p>
              <div className="flex gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="min-h-10 px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="min-h-10 px-4 py-2 text-sm font-semibold bg-[var(--primary-strong)] text-white rounded-[var(--radius-xs)] hover:bg-[var(--primary-hover)] transition-colors duration-150"
                >
                  Clear history
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Callback Request Sheet */}
      <CallbackRequestSheet isOpen={showCallbackSheet} onClose={() => setShowCallbackSheet(false)} />
    </div>
  );
}
