'use client';

import { useState, useRef, useEffect, useCallback } from "react";
import SectionContainer from "@/components/layout/SectionContainer";
import { Send, Bot, User, MessageSquareText, Compass, Loader2, MessageSquare, Lock, X, RotateCcw, Building2, MapPin, ShieldCheck, TriangleAlert } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { storage } from "@/lib/storage";
import { useGuestMode } from "@/hooks/useGuestMode";
import { createResourceCache } from "@/lib/client-cache";
import CallbackRequestSheet from "@/components/conversion/CallbackRequestSheet";
import { toast } from "sonner";

interface Message {
  role: 'user' | 'assistant';
  content: string;
  /** Rendered as a distinct error turn instead of an answer. */
  error?: boolean;
  /** The question that failed, so Retry can re-ask it. */
  retryQuestion?: string;
}

interface AIChatCacheData {
  messages: Message[];
  remaining: number;
  hasStartedChat: boolean;
}

// ─── Constants & Caching ────────────────────────────────────────────────────────
const MAX_MESSAGES = 5;
const CHAT_STORAGE_KEY = 'propcinity_ai_chat_cache';

const aiChatResourceCache = createResourceCache<AIChatCacheData>('ai-chat:data', 10 * 60 * 1000);

const PRESET_QUESTIONS = [
  { icon: MapPin, text: "Which areas in Pune have best value for 2BHK under 80L?" },
  { icon: Building2, text: "Which builders have the best delivery track record in Pune?" },
  { icon: ShieldCheck, text: "What should I check before booking an under-construction property?" },
  { icon: Compass, text: "Compare Hinjewadi vs Kharadi for long-term appreciation" },
];

function parseBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-bold">{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function getInitialChatData(welcomeMsg: Message): AIChatCacheData {
  const cached = aiChatResourceCache.get();
  if (cached && Array.isArray(cached.messages) && cached.messages.length > 0) {
    return cached;
  }
  const stored = storage.get<AIChatCacheData | null>(CHAT_STORAGE_KEY, null);
  if (stored && Array.isArray(stored.messages) && stored.messages.length > 0) {
    aiChatResourceCache.set(stored);
    return stored;
  }
  return {
    messages: [welcomeMsg],
    remaining: MAX_MESSAGES,
    hasStartedChat: false,
  };
}

// ─── Guest Preview + Unlock Screen UI (shows sample Pune Q&As before sign-up) ──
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
            Preview how our AI Advisor breaks down localities, RERA checks, and total ownership trade-offs — then create a free account for 5 personalized questions per day.
          </p>
        </div>

        {/* Interactive sample Q&A preview */}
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
                Create free account (5 questions/day)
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

  const WELCOME_MESSAGE: Message = {
    role: 'assistant',
    content:
      "Hi! I'm your Propcinity Advisor. I have verified RERA data on top residential projects across Pune. Ask me anything: which areas suit your budget, builder track records, or what to inspect before booking.",
  };

  const initialDataRef = useRef<AIChatCacheData | null>(null);
  if (!initialDataRef.current) {
    initialDataRef.current = getInitialChatData(WELCOME_MESSAGE);
  }

  const [messages, setMessages] = useState<Message[]>(initialDataRef.current.messages);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [remaining, setRemaining] = useState(MAX_MESSAGES);
  const [hasStartedChat, setHasStartedChat] = useState(initialDataRef.current.hasStartedChat);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showCallbackSheet, setShowCallbackSheet] = useState(false);
  const [isSyncing, setIsSyncing] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const clearDialogRef = useRef<HTMLDivElement>(null);
  const shouldAutoScroll = useRef(true);

  const hasCheckedOnce = useRef(false);
  useEffect(() => {
    if (!isChecking) hasCheckedOnce.current = true;
  }, [isChecking]);

  const updateCache = useCallback((msgs: Message[], rem: number) => {
    const hasStarted = msgs.length > 1;
    setMessages(msgs);
    setRemaining(rem);
    setHasStartedChat(hasStarted);
    const cacheData: AIChatCacheData = { messages: msgs, remaining: rem, hasStartedChat: hasStarted };
    aiChatResourceCache.set(cacheData);
    storage.set(CHAT_STORAGE_KEY, cacheData);
  }, []);

  // Single sync effect — fetches remaining count + messages from server on mount.
  // This keeps the daily limit in sync across devices (Redis is server-side).
  useEffect(() => {
    if (isChecking || isGuest) {
      setIsSyncing(false);
      return;
    }
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch('/api/ai/ask');
        const data = await res.json();
        if (cancelled) return;

        // Always prefer server remaining count — it's the cross-device source of truth (Redis)
        if (typeof data.remainingToday === 'number') {
          setRemaining(data.remainingToday);
        }

        // Sync messages from DB if available
        if (Array.isArray(data.messages) && data.messages.length > 0) {
          const serverMsgs = data.messages.map((m: any) => ({ role: m.role, content: m.content }));
          updateCache(serverMsgs, typeof data.remainingToday === 'number' ? data.remainingToday : MAX_MESSAGES);
        }
      } catch {
        // Network hiccup — cached state remains visible smoothly
      } finally {
        if (!cancelled) setIsSyncing(false);
      }
    })();

    return () => { cancelled = true };
  }, [isChecking, isGuest, updateCache]);

  // Smart scroll: only auto-scroll message container if user is near bottom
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

  // Auto-grow textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [input]);

  // Clear-history dialog: trap focus, close on Escape, restore focus on close.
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

  const isLimitReached = remaining <= 0;

  const requestAnswer = async (questionText: string, baseMsgs: Message[]) => {
    setIsLoading(true);
    shouldAutoScroll.current = true;

    const fail = (content: string) => {
      updateCache(
        [...baseMsgs, { role: 'assistant' as const, content, error: true, retryQuestion: questionText }],
        remaining
      );
    };

    try {
      const userIntent = storage.get<any>('userIntent', null);

      const userContext = userIntent ? {
        location: userIntent.city || userIntent.location || undefined,
        budget: (typeof userIntent.budget?.max === 'number' && isFinite(userIntent.budget.max)) ? userIntent.budget.max
          : (typeof userIntent.budgetMax === 'number' && isFinite(userIntent.budgetMax)) ? userIntent.budgetMax
          : undefined,
        bhk: Array.isArray(userIntent.bhkType) ? userIntent.bhkType.join(', ') : userIntent.bhkType || undefined,
      } : undefined;

      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: questionText, userContext }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 429) {
        if (data?.code === 'daily_limit') {
          updateCache(
            [...baseMsgs, { role: 'assistant' as const, content: data.error }],
            0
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
      const finalMsgs = [...baseMsgs, { role: 'assistant' as const, content: assistantContent }];
      const newRem = typeof data.remainingToday === 'number' ? data.remainingToday : remaining;
      updateCache(finalMsgs, newRem);
    } catch {
      fail("I'm having trouble connecting right now. Please try again in a moment.");
    } finally {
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

  /** Re-ask the question behind a failed turn, replacing the error bubble. */
  const retryQuestion = async (errorIndex: number) => {
    const failed = messages[errorIndex];
    if (!failed?.retryQuestion || isLoading || isLimitReached || isGuest) return;

    const withoutError = messages.filter((_, i) => i !== errorIndex);
    updateCache(withoutError, remaining);
    await requestAnswer(failed.retryQuestion, withoutError);
  };

  const handleSend = () => {
    sendQuestion(input);
  };

  const handleClearChat = async () => {
    const previousMsgs = messages;
    setShowClearConfirm(false);
    try {
      const res = await fetch('/api/ai/ask', { method: 'DELETE' });
      if (!res.ok) throw new Error('delete failed');
      updateCache([WELCOME_MESSAGE], remaining);
    } catch {
      updateCache(previousMsgs, remaining); // keep UI and server in agreement
      toast.error('Could not clear your chat history. Please try again.');
    }
  };

  // ── Main render ─────────────────────────────────────────────────────────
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
                <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}>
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
          {/* Sub-Header Bar (Fixed at top of chat container) */}
          <div className="flex-shrink-0 bg-[var(--surface)] border-b border-[var(--border)] px-3 py-2 sm:px-4 z-10">
            <SectionContainer wide className="p-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquareText className="w-4 h-4 text-[var(--primary-strong)] flex-shrink-0" aria-hidden="true" />
                  <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate" style={{ fontFamily: 'var(--font-display)' }}>
                    Propcinity AI Advisor
                  </span>
                  <span className="text-xs text-[var(--text-muted)] hidden sm:inline">RERA verified</span>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {hasStartedChat && (
                    <button
                      type="button"
                      onClick={() => setShowClearConfirm(true)}
                      aria-label="Clear chat history"
                      className="inline-flex items-center px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--primary-strong)] rounded-[var(--radius-xs)] border border-transparent hover:border-[var(--border)] transition-colors duration-150"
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
                    <span className="font-mono">{isLimitReached ? 'Limit reached' : `${remaining} left`}</span>
                  </div>
                </div>
              </div>
            </SectionContainer>
          </div>

          {/* Scrollable Messages Container */}
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[var(--background)] px-4 py-4 sm:px-6 flex flex-col"
          >
            <SectionContainer wide className="p-0 max-w-4xl mx-auto space-y-3.5 w-full">
              {messages.map((m, i) => (
                <motion.div
                  initial={hasCheckedOnce.current ? { opacity: 0, y: 8 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  key={i}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[88%] sm:max-w-[78%] flex gap-2.5 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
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
                          ? 'bg-[var(--primary-strong)] text-white rounded-[var(--radius)] rounded-tr-[var(--radius-xs)] font-medium'
                          : m.error
                            ? 'bg-[var(--danger-light)] border border-[var(--danger)]/35 text-[var(--text-primary)] rounded-[var(--radius)] rounded-tl-[var(--radius-xs)]'
                            : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)] shadow-[var(--shadow-sm)] rounded-[var(--radius)] rounded-tl-[var(--radius-xs)]'
                      }`}
                    >
                      {m.role === 'assistant' && m.error ? (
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
                        <div className="whitespace-pre-wrap">{m.role === 'user' ? m.content : parseBold(m.content)}</div>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}

              {/* Syncing indicator — shows briefly while loading server data */}
              {isSyncing && !isLoading && messages.length <= 1 && (
                <div className="flex justify-center py-2">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    <span>Syncing your chat...</span>
                  </div>
                </div>
              )}

              {/* Loading / Typing indicator */}
              {isLoading && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
                  <div className="flex gap-2.5 max-w-[88%] sm:max-w-[78%]">
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-[var(--radius-xs)] flex-shrink-0 flex items-center justify-center bg-[var(--surface-dark)] text-[var(--text-inverse)] border border-[var(--surface-dark)]">
                      <Bot className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="px-4 py-3 rounded-[var(--radius)] rounded-tl-[var(--radius-xs)] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-sm)] flex items-center gap-2.5">
                      <Loader2 className="w-3.5 h-3.5 text-[var(--primary-strong)] animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      <span className="text-xs text-[var(--text-secondary)] font-medium">Analyzing Pune property data...</span>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Limit reached banner */}
              {isLimitReached && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-center px-2 py-2">
                  <div className="w-full max-w-sm bg-[var(--warning-light)] border border-[var(--warning)]/30 rounded-[var(--radius)] p-4 text-center">
                    <p className="text-xs font-bold text-[var(--text-primary)]">Daily limit reached</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      You&apos;ve used today&apos;s {MAX_MESSAGES} AI questions. Your limit resets tomorrow.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowCallbackSheet(true)}
                      className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 bg-[var(--primary-strong)] text-white text-xs font-semibold rounded-[var(--radius-xs)] hover:bg-[#AE2E00] transition-colors duration-150"
                    >
                      Talk to a Pune Expert
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Quick Prompt Cards — visible when chat is fresh */}
              {!hasStartedChat && messages.length <= 1 && !isLimitReached && (
                <div className="pt-2">
                  <div className="text-xs font-semibold text-[var(--text-muted)] mb-2.5 flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-[var(--primary-strong)]" aria-hidden="true" />
                    <span>Suggested questions</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {PRESET_QUESTIONS.map((p, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => sendQuestion(p.text)}
                        className="flex items-start gap-2.5 p-3.5 text-left bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-sm)] rounded-[var(--radius-sm)] transition-colors duration-150 group"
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

          {/* Fixed Composer Bar at bottom of chat viewport */}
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
                      handleSend();
                    }
                  }}
                  disabled={isLoading || isLimitReached}
                  placeholder={
                    isLimitReached ? "Daily limit reached. Come back tomorrow." : "Ask anything about Pune real estate..."
                  }
                  rows={1}
                  aria-label="Ask Propcinity AI a question"
                  className="flex-1 min-w-0 resize-none overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden px-4 py-3 text-base sm:text-sm bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25 focus-visible:border-[var(--primary-strong)] focus:bg-[var(--surface)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150"
                  style={{ maxHeight: '120px' }}
                />
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={!input.trim() || isLoading || isLimitReached}
                  aria-label="Send question"
                  className="flex-shrink-0 w-11 h-11 bg-[var(--primary-strong)] text-white rounded-[var(--radius-sm)] flex items-center justify-center hover:bg-[#AE2E00] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-[var(--text-muted)]">
                AI answers use Propcinity&apos;s project data and can be wrong. Check details before you decide;
                this isn&apos;t legal or financial advice.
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
                This will clear your current AI chat conversation.
              </p>
              <div className="flex gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="px-4 py-2 text-sm font-semibold bg-[var(--primary-strong)] text-white rounded-[var(--radius-xs)] hover:bg-[#AE2E00] transition-colors duration-150"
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
