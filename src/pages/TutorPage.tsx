import React, { useEffect, useState } from 'react';
import { AlertCircle, Send, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../api';
import type { TutorMessage } from '../types';

interface TutorPageProps {
  initialContext?: { courseId: string; lessonId: string } | null;
  onClearContext?: () => void;
  onNotify: (msg: string) => void;
}

const SUGGESTED_PROMPTS = [
  'What skill should I focus on next to close my biggest gap?',
  'Explain this lesson concept with a simple practical example.',
  'Create a 3-step practice exercise for my target career goal.',
  'How do my completed courses connect to my upcoming roadmap stages?',
];

export function TutorPage({ initialContext, onClearContext, onNotify }: TutorPageProps) {
  const [history, setHistory] = useState<TutorMessage[]>([]);
  const [geminiConfigured, setGeminiConfigured] = useState(true);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getTutorHistory()
      .then((res) => {
        setHistory(res.history);
        setGeminiConfigured(res.geminiConfigured);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleAsk = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || sending) return;
    setError(null);
    setSending(true);
    try {
      const res = await api.askTutor({
        question: clean,
        courseId: initialContext?.courseId,
        lessonId: initialContext?.lessonId,
      });
      setHistory(res.history);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Tutor.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    await api.clearTutorHistory().catch(() => {});
    setHistory([]);
    onNotify('Conversation cleared.');
  };

  return (
    <div className="space-y-5 flex flex-col max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            AI Learning Tutor
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ask grounded questions about your lessons, skill gaps, and personalised roadmap.
          </p>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear History
          </button>
        )}
      </div>

      {!geminiConfigured && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            AI Tutor replies are currently unavailable because the server AI service is not configured in this environment.
          </span>
        </div>
      )}

      {initialContext && (
        <div className="px-3.5 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-200 flex items-center justify-between gap-2">
          <span>
            Asking with lesson context attached (Course: {initialContext.courseId} · Lesson: {initialContext.lessonId})
          </span>
          {onClearContext && (
            <button type="button" onClick={onClearContext} className="p-0.5 hover:opacity-70 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 min-h-[360px] max-h-[520px] overflow-y-auto space-y-4">
        {loading ? (
          <p className="text-sm text-slate-500">Loading conversation...</p>
        ) : history.length === 0 ? (
          <div className="space-y-4 py-6">
            <p className="text-sm text-slate-500 text-center">
              Start a conversation or try one of these prompts:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SUGGESTED_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleAsk(p)}
                  className="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        ) : (
          history.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                }`}
              >
                {m.text}
                {m.role === 'assistant' && (
                  <p className="text-[10px] opacity-60 mt-1.5">
                    {new Date(m.createdAt).toLocaleTimeString()}
                  </p>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk(question);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about a lesson, prerequisite, or practice problem..."
          className="flex-1 px-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        />
        <button
          type="submit"
          disabled={sending || !question.trim()}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium rounded-xl bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          {sending ? 'Thinking...' : 'Ask'}
        </button>
      </form>
    </div>
  );
}
