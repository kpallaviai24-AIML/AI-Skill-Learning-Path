import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  MessageSquareText,
  Sparkles,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { api } from '../api';
import type { LmsWorkspace, PlacementWorkspace } from '../types';

interface PlacementPrepPageProps {
  learnerId: string;
  onLmsWorkspaceUpdated: (workspace: LmsWorkspace, toastMsg?: string) => void;
}

export const PlacementPrepPage: React.FC<PlacementPrepPageProps> = ({
  learnerId,
  onLmsWorkspaceUpdated,
}) => {
  const [tab, setTab] = useState<'aptitude' | 'technical' | 'mock'>('aptitude');
  const [workspace, setWorkspace] = useState<PlacementWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Aptitude state
  const [aptAnswers, setAptAnswers] = useState<Record<string, number>>({});
  const [aptResult, setAptResult] = useState<{
    correct: number;
    total: number;
    scorePercent: number;
    awardedXp: number;
    results: Array<{
      questionId: string;
      topic: string;
      isCorrect: boolean;
      correctIndex: number;
      explanation: string;
    }>;
  } | null>(null);
  const [submittingApt, setSubmittingApt] = useState(false);

  // Technical Round state
  const [selectedRoundId, setSelectedRoundId] = useState<string>('');
  const [techAnswers, setTechAnswers] = useState<Record<string, number>>({});
  const [techResult, setTechResult] = useState<{
    roundTitle: string;
    correct: number;
    total: number;
    scorePercent: number;
    awardedXp: number;
    results: Array<{
      questionId: string;
      skillId: string;
      isCorrect: boolean;
      correctIndex: number;
      explanation: string;
    }>;
  } | null>(null);
  const [submittingTech, setSubmittingTech] = useState(false);

  // Mock Interview state
  const [selectedMockId, setSelectedMockId] = useState<string>('');
  const [mockDrafts, setMockDrafts] = useState<Record<string, string>>({});
  const [mockResult, setMockResult] = useState<{
    interviewId: string;
    title: string;
    scorePercent: number;
    awardedXp: number;
    matchedKeywords: string[];
    missingKeywords: string[];
    rubricPoints: string[];
    modelAnswer: string;
  } | null>(null);
  const [submittingMock, setSubmittingMock] = useState(false);

  const loadWorkspace = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getPlacementWorkspace(learnerId);
      setWorkspace(data);
      if (!selectedRoundId && data.technicalRounds[0]) {
        setSelectedRoundId(data.technicalRounds[0].id);
      }
      if (!selectedMockId && data.mockInterviews[0]) {
        setSelectedMockId(data.mockInterviews[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Placement Prep workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learnerId]);

  const handleSubmitAptitude = async () => {
    if (!workspace) return;
    const answers = Object.entries(aptAnswers).map(([questionId, selectedIndex]) => ({
      questionId,
      selectedIndex,
    }));
    if (answers.length === 0) return;
    setSubmittingApt(true);
    setError(null);
    try {
      const res = await api.submitAptitudeTest({ learnerId, answers });
      setAptResult({
        correct: res.correct,
        total: res.total,
        scorePercent: res.scorePercent,
        awardedXp: res.awardedXp,
        results: res.results,
      });
      onLmsWorkspaceUpdated(
        res.lmsWorkspace,
        `Aptitude test scored ${res.scorePercent}%${res.awardedXp > 0 ? ` (+${res.awardedXp} XP)` : ''}.`,
      );
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to score aptitude test.');
    } finally {
      setSubmittingApt(false);
    }
  };

  const activeRound =
    workspace?.technicalRounds.find((r) => r.id === selectedRoundId) ||
    workspace?.technicalRounds[0];

  const handleSubmitTechnical = async () => {
    if (!activeRound) return;
    const answers = Object.entries(techAnswers).map(([questionId, selectedIndex]) => ({
      questionId,
      selectedIndex,
    }));
    if (answers.length === 0) return;
    setSubmittingTech(true);
    setError(null);
    try {
      const res = await api.submitTechnicalRound({
        learnerId,
        roundId: activeRound.id,
        answers,
      });
      setTechResult({
        roundTitle: res.roundTitle,
        correct: res.correct,
        total: res.total,
        scorePercent: res.scorePercent,
        awardedXp: res.awardedXp,
        results: res.results,
      });
      onLmsWorkspaceUpdated(
        res.lmsWorkspace,
        `Technical round scored ${res.scorePercent}%${res.awardedXp > 0 ? ` (+${res.awardedXp} XP)` : ''}.`,
      );
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit technical round.');
    } finally {
      setSubmittingTech(false);
    }
  };

  const activeMock =
    workspace?.mockInterviews.find((m) => m.id === selectedMockId) ||
    workspace?.mockInterviews[0];

  const handleSubmitMock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMock) return;
    setSubmittingMock(true);
    setError(null);
    try {
      const res = await api.submitMockInterview({
        learnerId,
        interviewId: activeMock.id,
        responseText: mockDrafts[activeMock.id] || '',
      });
      setMockResult({
        interviewId: res.interviewId,
        title: res.title,
        scorePercent: res.scorePercent,
        awardedXp: res.awardedXp,
        matchedKeywords: res.matchedKeywords,
        missingKeywords: res.missingKeywords,
        rubricPoints: res.rubricPoints,
        modelAnswer: res.modelAnswer,
      });
      onLmsWorkspaceUpdated(
        res.lmsWorkspace,
        `Mock interview rubric score: ${res.scorePercent}%${res.awardedXp > 0 ? ` (+${res.awardedXp} XP)` : ''}.`,
      );
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to score mock interview.');
    } finally {
      setSubmittingMock(false);
    }
  };

  if (loading && !workspace) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-sm text-slate-500">
        Loading Placement Preparation workspace…
      </div>
    );
  }

  if (!workspace) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-900">
        {error || 'Placement workspace unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
              <Briefcase className="w-4 h-4" />
              <span>Career Readiness &amp; Placement Preparation</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
              Placement Prep · {workspace.careerGoalTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              Practice quantitative engineering aptitude, skill-matched technical screening rounds, and rubric-graded mock interviews.
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="px-4 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Career Readiness</p>
              <p className="text-lg font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400">
                {workspace.readinessScore}%
              </p>
            </div>
          </div>
        </div>

        {workspace.focusSkills.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              Priority Gap Focus:
            </span>
            {workspace.focusSkills.map((fs) => (
              <span
                key={fs.skillId}
                className="px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-medium"
              >
                {fs.skillName} ({fs.status})
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setTab('aptitude')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'aptitude'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            Aptitude Test ({workspace.aptitudeQuestions.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('technical')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'technical'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            Technical Rounds ({workspace.technicalRounds.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('mock')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'mock'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            Mock Interviews ({workspace.mockInterviews.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-900 dark:text-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: APTITUDE TEST */}
      {tab === 'aptitude' && (
        <div className="space-y-5">
          {aptResult && (
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                  Aptitude Evaluation: {aptResult.correct} / {aptResult.total} correct ({aptResult.scorePercent}%)
                </p>
                <p className="text-xs text-emerald-800 dark:text-emerald-300">
                  {aptResult.awardedXp > 0
                    ? `Earned +${aptResult.awardedXp} XP toward your placement readiness.`
                    : 'Attempt recorded in history.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAptAnswers({});
                  setAptResult(null);
                }}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-emerald-900 dark:text-emerald-200 cursor-pointer"
              >
                Retake Aptitude Set
              </button>
            </div>
          )}

          <div className="space-y-4">
            {workspace.aptitudeQuestions.map((q, idx) => {
              const graded = aptResult?.results.find((r) => r.questionId === q.id);
              return (
                <div
                  key={q.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      Q{idx + 1} · {q.topic} · {q.difficulty}
                    </span>
                    {q.recommendedForUser && (
                      <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium">
                        Aligned with Your Skill Profile
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                    {q.prompt}
                  </p>
                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const selected = aptAnswers[q.id] === optIdx;
                      let cls =
                        'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200';
                      if (graded) {
                        if (optIdx === graded.correctIndex) {
                          cls =
                            'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200';
                        } else if (selected && !graded.isCorrect) {
                          cls =
                            'border-red-400 bg-red-50 dark:bg-red-950/50 text-red-950 dark:text-red-200';
                        }
                      } else if (selected) {
                        cls =
                          'border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-blue-950 dark:text-blue-100 font-medium';
                      }
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={Boolean(graded)}
                          onClick={() => setAptAnswers((p) => ({ ...p, [q.id]: optIdx }))}
                          className={`w-full text-left px-4 py-2.5 text-sm rounded-lg border flex items-center justify-between gap-2 cursor-pointer ${cls}`}
                        >
                          <span>{opt}</span>
                          {graded && optIdx === graded.correctIndex && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                          {graded && selected && !graded.isCorrect && (
                            <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {graded && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {graded.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {!aptResult && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={Object.keys(aptAnswers).length === 0 || submittingApt}
                onClick={handleSubmitAptitude}
                className="px-6 py-2.5 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {submittingApt
                  ? 'Scoring Aptitude…'
                  : `Submit Aptitude Answers (${Object.keys(aptAnswers).length}/${workspace.aptitudeQuestions.length})`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: TECHNICAL ROUNDS */}
      {tab === 'technical' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {workspace.technicalRounds.map((round) => {
              const selected = activeRound?.id === round.id;
              return (
                <button
                  key={round.id}
                  type="button"
                  onClick={() => {
                    setSelectedRoundId(round.id);
                    setTechAnswers({});
                    setTechResult(null);
                  }}
                  className={`p-5 rounded-xl border text-left space-y-2 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {round.difficulty} · <Clock className="w-3 h-3 inline" />{' '}
                      {round.durationMinutes}m · +{round.xpReward} XP
                    </span>
                    {round.recommendedForCareer && (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-medium">
                        Recommended
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {round.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Skills: {round.skillNames.join(', ')}
                  </p>
                </button>
              );
            })}
          </div>

          {activeRound && (
            <div className="space-y-4">
              {techResult && (
                <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                      {techResult.roundTitle}: {techResult.correct}/{techResult.total} correct ({techResult.scorePercent}%)
                    </p>
                    <p className="text-xs text-emerald-800 dark:text-emerald-300">
                      {techResult.awardedXp > 0
                        ? `Earned +${techResult.awardedXp} XP.`
                        : 'Score recorded in placement history.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTechAnswers({});
                      setTechResult(null);
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-emerald-900 dark:text-emerald-200 cursor-pointer"
                  >
                    Retake Round
                  </button>
                </div>
              )}

              {activeRound.questions.map((q, idx) => {
                const graded = techResult?.results.find((r) => r.questionId === q.id);
                return (
                  <div
                    key={q.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Question {idx + 1} · Skill: {q.skillName}
                    </p>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {q.prompt}
                    </p>
                    <div className="space-y-2">
                      {q.options.map((opt, optIdx) => {
                        const selected = techAnswers[q.id] === optIdx;
                        let cls =
                          'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200';
                        if (graded) {
                          if (optIdx === graded.correctIndex) {
                            cls =
                              'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200';
                          } else if (selected && !graded.isCorrect) {
                            cls =
                              'border-red-400 bg-red-50 dark:bg-red-950/50 text-red-950 dark:text-red-200';
                          }
                        } else if (selected) {
                          cls =
                            'border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-blue-950 dark:text-blue-100 font-medium';
                        }
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={Boolean(graded)}
                            onClick={() => setTechAnswers((p) => ({ ...p, [q.id]: optIdx }))}
                            className={`w-full text-left px-4 py-2.5 text-sm rounded-lg border cursor-pointer ${cls}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {graded && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800">
                        {graded.explanation}
                      </p>
                    )}
                  </div>
                );
              })}

              {!techResult && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={Object.keys(techAnswers).length === 0 || submittingTech}
                    onClick={handleSubmitTechnical}
                    className="px-6 py-2.5 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                  >
                    {submittingTech
                      ? 'Scoring Technical Round…'
                      : `Submit Round (${Object.keys(techAnswers).length}/${activeRound.questions.length})`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STRUCTURED MOCK INTERVIEWS */}
      {tab === 'mock' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-3">
            {workspace.mockInterviews.map((mock) => (
              <button
                key={mock.id}
                type="button"
                onClick={() => {
                  setSelectedMockId(mock.id);
                  setMockResult(null);
                }}
                className={`w-full text-left p-5 rounded-xl border space-y-2 cursor-pointer transition-colors ${
                  activeMock?.id === mock.id
                    ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-600'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {mock.difficulty} · +{mock.xpReward} XP
                  </span>
                  {mock.recommendedForCareer && (
                    <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium">
                      Career Match
                    </span>
                  )}
                </div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {mock.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Focus Skill: {mock.skillName}
                </p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            {activeMock && (
              <>
                <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                    Structured Technical Panel Scenario · {activeMock.skillName}
                  </p>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {activeMock.title}
                  </h2>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {activeMock.prompt}
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Evaluation Rubric Criteria
                  </p>
                  <ul className="text-xs text-slate-600 dark:text-slate-300 list-disc list-inside space-y-1">
                    {activeMock.rubricPoints.map((rp) => (
                      <li key={rp}>{rp}</li>
                    ))}
                  </ul>
                </div>

                <form onSubmit={handleSubmitMock} className="space-y-3">
                  <label
                    htmlFor="mock-response"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    Your Structured Interview Answer (min 35 characters)
                  </label>
                  <textarea
                    id="mock-response"
                    rows={5}
                    value={mockDrafts[activeMock.id] || ''}
                    onChange={(e) =>
                      setMockDrafts((p) => ({ ...p, [activeMock.id]: e.target.value }))
                    }
                    placeholder="Walk through your engineering reasoning, safety checks, measurements, and corrective action…"
                    className="w-full p-3.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingMock}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {submittingMock
                        ? 'Evaluating Answer…'
                        : `Evaluate Interview Response (+${activeMock.xpReward} XP)`}
                    </button>
                  </div>
                </form>

                {mockResult && mockResult.interviewId === activeMock.id && (
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Rubric Coverage Score
                      </span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-sm">
                        {mockResult.scorePercent}%
                      </span>
                    </div>
                    {mockResult.matchedKeywords.length > 0 && (
                      <p className="text-emerald-700 dark:text-emerald-400">
                        Key engineering concepts covered: {mockResult.matchedKeywords.join(', ')}
                      </p>
                    )}
                    {mockResult.missingKeywords.length > 0 && (
                      <p className="text-amber-700 dark:text-amber-400">
                        Additional concepts to mention: {mockResult.missingKeywords.join(', ')}
                      </p>
                    )}
                    <div className="p-3.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-1">
                      <p className="font-semibold text-blue-950 dark:text-blue-200">
                        Reference Model Answer
                      </p>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                        {mockResult.modelAnswer}
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Attempt History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Recent Placement Preparation Attempts
        </h2>
        {[
          ...workspace.history.aptitudeAttempts,
          ...workspace.history.technicalRoundAttempts,
          ...workspace.history.mockInterviewAttempts,
        ].length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No placement practice attempts recorded yet. Complete an aptitude test, technical round, or mock interview above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 font-medium">Track</th>
                  <th className="py-2 px-4 font-medium">Title</th>
                  <th className="py-2 px-4 font-medium">Details</th>
                  <th className="py-2 pl-4 font-medium text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {[
                  ...workspace.history.aptitudeAttempts,
                  ...workspace.history.technicalRoundAttempts,
                  ...workspace.history.mockInterviewAttempts,
                ]
                  .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
                  .slice(0, 8)
                  .map((att) => (
                    <tr key={att.id}>
                      <td className="py-2.5 pr-4 uppercase font-mono text-blue-700 dark:text-blue-400">
                        {att.type.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {att.title}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                        {att.details}
                      </td>
                      <td className="py-2.5 pl-4 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {att.scorePercent}%
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
