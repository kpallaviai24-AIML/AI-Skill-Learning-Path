import React, { useState } from 'react';
import { Send, BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import { api } from '../api';
import type { AssistantCitation } from '../types';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  grounded?: boolean;
  citations?: AssistantCitation[];
}

const INITIAL_SUGGESTIONS = [
  'Explain the complete project architecture.',
  'What is the role of Member 1?',
  'What is the role of Member 2?',
  'What is the role of Member 3?',
  'How many records are available in each dataset?',
  'What is the difference between a prerequisite and a related skill?',
  'How is skill proficiency calculated?',
  'Why is topological sorting used?',
  'How are courses recommended?',
  'What are the limitations of the current implementation?',
];

export const AssistantPage: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      grounded: true,
      text: 'Ask any question about this project’s architecture, Member 1–3 algorithms, datasets, RBAC authentication, or known limitations. Answers are retrieved directly from verified project documentation and source modules.',
      citations: [
        {
          section: 'Project Knowledge Index',
          sourceFile: 'README.md / server/services/*',
          excerpt:
            'Indexed modules include Member 1 (skills, NLP, DAG), Member 2 (profiling, quiz, weighted gaps), Member 3 (topological roadmap, TF-IDF), and RBAC auth.',
        },
      ],
    },
  ]);
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const [input, setInput] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>(INITIAL_SUGGESTIONS);
  const [loading, setLoading] = useState(false);

  const toggleSources = (msgId: string) => {
    setExpandedSources((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  };

  const sendQuestion = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || loading) return;

    const historyPayload = messages
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsg: Message = { id: `u_${Date.now()}`, role: 'user', text: clean };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await api.askAssistant(clean, historyPayload);
      const botMsg: Message = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: res.answer,
        grounded: res.grounded,
        citations: res.citations,
      };
      setMessages((prev) => [...prev, botMsg]);
      if (res.suggestedQuestions.length > 0) {
        setSuggestions(res.suggestedQuestions);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          grounded: false,
          text: err instanceof Error ? err.message : 'Failed to query project knowledge base.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900">Project Knowledge Assistant</h1>
        <p className="text-sm text-slate-600 mt-1">
          Follow-up aware Q&amp;A grounded strictly in project source files, dataset records, and documentation. Unsupported topics are explicitly refused.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chat Column */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col h-[590px]">
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.map((msg) => {
              const isExpanded = Boolean(expandedSources[msg.id]);
              return (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl p-4 text-sm leading-relaxed space-y-2.5 ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>
                    {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 space-y-2">
                        <button
                          type="button"
                          onClick={() => toggleSources(msg.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>
                            {isExpanded
                              ? `Hide Sources (${msg.citations.length})`
                              : `Show Sources (${msg.citations.length})`}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {isExpanded && (
                          <div className="space-y-2 pt-1">
                            {msg.citations.map((c, idx) => (
                              <div
                                key={idx}
                                className="p-2.5 bg-white border border-slate-200 rounded-lg text-xs space-y-1"
                              >
                                <p className="font-semibold text-slate-900">
                                  {c.section}{' '}
                                  <span className="font-mono font-normal text-slate-500">
                                    ({c.sourceFile})
                                  </span>
                                </p>
                                {c.excerpt && (
                                  <p className="text-slate-600 leading-relaxed">{c.excerpt}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {loading && (
              <p className="text-xs text-slate-500">Searching project documentation and modules…</p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="p-4 border-t border-slate-200 flex items-center gap-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about Member 1, DAGs, datasets, proficiency scoring, or follow up…"
              className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              Ask
            </button>
          </form>
        </div>

        {/* Quick Questions Panel */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 self-start">
          <h2 className="text-sm font-semibold text-slate-900">Review Questions</h2>
          <p className="text-xs text-slate-500">
            Click any prompt below to query the grounded project knowledge base.
          </p>
          <div className="space-y-2">
            {suggestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendQuestion(q)}
                className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
