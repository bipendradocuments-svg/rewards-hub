import React, { useState } from 'react';
import { Send, ShieldCheck, Sparkles } from 'lucide-react';
import { useRewards } from '../context/RewardsContext';
import {
  answerRewardsQuestion,
  AssistantAnswer,
  SUGGESTED_ASSISTANT_QUESTIONS,
} from '../utils/assistant';

export function AssistantPage() {
  const {
    memberships,
    transactions,
    expiryBatches,
    vouchers,
    expiryAlerts,
  } = useRewards();

  const [queryInput, setQueryInput] = useState('');
  const [conversation, setConversation] = useState<AssistantAnswer[]>(() => [
    answerRewardsQuestion({
      question: 'Which points are expiring next?',
      memberships,
      transactions,
      batches: expiryBatches,
      vouchers,
      expiryAlerts,
    }),
  ]);

  const ask = (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;
    const response = answerRewardsQuestion({
      question: trimmed,
      memberships,
      transactions,
      batches: expiryBatches,
      vouchers,
      expiryAlerts,
    });
    setConversation((prev) => [response, ...prev]);
    setQueryInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    ask(queryInput);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy">
          Verified Rewards Assistant
        </h1>
        <p className="text-xs sm:text-sm text-ink-secondary">
          Instant answers grounded strictly in your verified account records—zero fabricated data.
        </p>
      </div>

      <div className="rounded-card bg-teal-tint/50 border border-teal/25 p-4 flex items-start gap-3 text-xs text-navy">
        <ShieldCheck className="w-4 h-4 text-teal-dark shrink-0 mt-0.5" />
        <div>
          <strong>Grounded Verification Policy:</strong> Every answer is computed deterministically
          from your active vault’s memberships, expiry batches, vouchers, and transactions, and
          explicitly highlights external uncertainties (such as live seat availability).
        </div>
      </div>

      {/* Suggested Question Chips */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_ASSISTANT_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => ask(q)}
            className="px-3 py-1.5 rounded-full bg-white border border-border hover:border-navy text-xs font-semibold text-navy transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Question Input */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          id="assistant-query-input"
          type="text"
          value={queryInput}
          onChange={(e) => setQueryInput(e.target.value)}
          placeholder="Ask about expiring points, unused vouchers, earned points this year, or valuation..."
          className="rh-input flex-1"
        />
        <button id="assistant-ask-btn" type="submit" className="rh-btn-primary">
          <Send className="w-4 h-4" />
          <span>Ask</span>
        </button>
      </form>

      {/* Answers Feed */}
      <div className="space-y-4">
        {conversation.map((entry, idx) => (
          <article key={`${entry.question}_${idx}`} className="rh-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-teal-dark">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Q: {entry.question}</span>
            </div>

            <div className="text-base font-bold text-navy">{entry.headline}</div>

            <ul className="space-y-1.5 pl-4 list-disc text-xs text-ink-secondary">
              {entry.bullets.map((b, bIdx) => (
                <li key={bIdx} className="leading-relaxed">
                  {b}
                </li>
              ))}
            </ul>

            <div className="pt-2 border-t border-border text-[11px] text-ink-muted">
              {entry.uncertaintyDisclaimer}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
