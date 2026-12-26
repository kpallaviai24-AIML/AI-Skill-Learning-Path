import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  History,
  Loader2,
  RotateCcw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { api } from '../api';
import { PageHeader } from '../components/PageHeader';
import type { StudentRouteView } from '../utils/navigation';
import type {
  AssessmentAttempt,
  AssessmentQuestionPublic,
  AssignedAssessmentForLearner,
  CareerGoal,
  LearnerProfile,
  Skill,
  SkillGapReport,
} from '../types';

interface AssessmentPageProps {
  learner: LearnerProfile;
  careers: CareerGoal[];
  skills: Skill[];
  gapReport: SkillGapReport | null;
  assignedAssessments?: AssignedAssessmentForLearner[];
  focusSkillIds?: string[];
  mode: 'test' | 'results';
  onAssessmentCompleted: (updated: LearnerProfile) => Promise<void> | void;
  onAssignedUpdated?: () => Promise<void> | void;
  onNavigateView: (
    view: StudentRouteView,
    params?: Record<string, string | undefined | null>,
  ) => void;
  onBack: () => void;
  onNotify?: (msg: string) => void;
}

interface DraftState {
  careerGoalId: string;
  questions: AssessmentQuestionPublic[];
  singleAnswers: Record<string, number>;
  multiAnswers: Record<string, number[]>;
  textAnswers: Record<string, string>;
  currentIndex: number;
}

function getDraftKey(learnerId: string): string {
  return `skillpath_assessment_draft_${learnerId}`;
}

export function AssessmentPage({
  learner,
  careers,
  skills,
  gapReport,
  assignedAssessments = [],
  focusSkillIds,
  mode,
  onAssessmentCompleted,
  onAssignedUpdated,
  onNavigateView,
  onBack,
  onNotify,
}: AssessmentPageProps) {
  const [selectedCareerId, setSelectedCareerId] = useState(
    learner.careerGoalId || careers[0]?.id || '',
  );
  const [stage, setStage] = useState<'setup' | 'testing' | 'assigned'>('setup');
  const [questions, setQuestions] = useState<AssessmentQuestionPublic[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [singleAnswers, setSingleAnswers] = useState<Record<string, number>>({});
  const [multiAnswers, setMultiAnswers] = useState<Record<string, number[]>>({});
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const [activeAssigned, setActiveAssigned] = useState<AssignedAssessmentForLearner | null>(null);
  const [assignedSingle, setAssignedSingle] = useState<Record<string, number>>({});
  const [assignedMulti, setAssignedMulti] = useState<Record<string, number[]>>({});
  const [assignedText, setAssignedText] = useState<Record<string, string>>({});
  const [assignedSubmitting, setAssignedSubmitting] = useState(false);
  const [expandedFeedbackId, setExpandedFeedbackId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const skillNameMap = useMemo(() => new Map(skills.map((s) => [s.id, s.name])), [skills]);
  const selectedCareer = careers.find((c) => c.id === selectedCareerId) || careers[0];
  const history = learner.assessmentHistory || [];
  const latestAttempt: AssessmentAttempt | null = history[0] || null;
  const previousAttempt: AssessmentAttempt | null = history[1] || null;

  // Restore draft answers so students never lose progress during navigation or refresh
  useEffect(() => {
    if (mode !== 'test') return;
    try {
      const raw = sessionStorage.getItem(getDraftKey(learner.id));
      if (!raw) return;
      const parsed = JSON.parse(raw) as DraftState;
      if (parsed && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
        setSelectedCareerId(parsed.careerGoalId || learner.careerGoalId || careers[0]?.id || '');
        setQuestions(parsed.questions);
        setSingleAnswers(parsed.singleAnswers || {});
        setMultiAnswers(parsed.multiAnswers || {});
        setTextAnswers(parsed.textAnswers || {});
        setCurrentIndex(
          Math.max(0, Math.min(parsed.questions.length - 1, Number(parsed.currentIndex) || 0)),
        );
        setStage('testing');
      }
    } catch {
      // Ignore corrupt draft
    }
  }, [learner.id, mode, learner.careerGoalId, careers]);

  // Persist active draft whenever answers or current question change
  useEffect(() => {
    if (stage !== 'testing' || questions.length === 0) return;
    try {
      const draft: DraftState = {
        careerGoalId: selectedCareerId,
        questions,
        singleAnswers,
        multiAnswers,
        textAnswers,
        currentIndex,
      };
      sessionStorage.setItem(getDraftKey(learner.id), JSON.stringify(draft));
    } catch {
      // Ignore storage errors
    }
  }, [stage, selectedCareerId, questions, singleAnswers, multiAnswers, textAnswers, currentIndex, learner.id]);

  const clearDraft = () => {
    try {
      sessionStorage.removeItem(getDraftKey(learner.id));
    } catch {
      // Ignore storage errors
    }
  };

  const isQuestionAnswered = (q: AssessmentQuestionPublic): boolean => {
    const qType = q.questionType || 'mcq';
    if (qType === 'multi_select') return (multiAnswers[q.id]?.length || 0) > 0;
    if (qType === 'short_answer') return (textAnswers[q.id] || '').trim().length > 0;
    return singleAnswers[q.id] !== undefined;
  };

  const answeredCount = questions.filter(isQuestionAnswered).length;
  const unansweredIndices = questions
    .map((q, idx) => (isQuestionAnswered(q) ? -1 : idx))
    .filter((idx) => idx >= 0);

  const handleStartTest = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.getAssessmentQuestions({
        careerGoalId: selectedCareerId,
        skillIds: focusSkillIds && focusSkillIds.length > 0 ? focusSkillIds : undefined,
      });
      if (res.questions.length === 0) {
        setError('No questions are available for this career role right now.');
        return;
      }
      setQuestions(res.questions);
      setSingleAnswers({});
      setMultiAnswers({});
      setTextAnswers({});
      setCurrentIndex(0);
      setConfirmSubmitOpen(false);
      setStage('testing');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load skill test.');
    } finally {
      setLoading(false);
    }
  };

  const toggleMultiOption = (questionId: string, optionIdx: number) => {
    setMultiAnswers((prev) => {
      const current = prev[questionId] || [];
      const next = current.includes(optionIdx)
        ? current.filter((i) => i !== optionIdx)
        : [...current, optionIdx];
      return { ...prev, [questionId]: next };
    });
  };

  const handleConfirmSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      if (selectedCareerId && selectedCareerId !== learner.careerGoalId) {
        await api.updateLearner(learner.id, { careerGoalId: selectedCareerId });
      }

      const payloadAnswers = questions.map((q) => {
        const qType = q.questionType || 'mcq';
        if (qType === 'multi_select') {
          return { questionId: q.id, selectedIndices: multiAnswers[q.id] || [] };
        }
        if (qType === 'short_answer') {
          return { questionId: q.id, answerText: (textAnswers[q.id] || '').trim() };
        }
        return { questionId: q.id, selectedIndex: singleAnswers[q.id] };
      });

      const res = await api.submitAssessment({
        learnerId: learner.id,
        answers: payloadAnswers,
      });

      clearDraft();
      setConfirmSubmitOpen(false);
      setStage('setup');
      setQuestions([]);
      await onAssessmentCompleted(res.learner);
      onNavigateView('assessment-results');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit your answers.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetTest = () => {
    clearDraft();
    setQuestions([]);
    setSingleAnswers({});
    setMultiAnswers({});
    setTextAnswers({});
    setCurrentIndex(0);
    setConfirmSubmitOpen(false);
    setStage('setup');
  };

  const handleStartAssigned = async (item: AssignedAssessmentForLearner) => {
    setError(null);
    setLoading(true);
    try {
      await api.startAssignedAssessment(item.assignment.id);
      setActiveAssigned(item);
      setAssignedSingle({});
      setAssignedMulti({});
      setAssignedText({});
      setStage('assigned');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start assigned assessment.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAssigned = async () => {
    if (!activeAssigned) return;
    setError(null);
    setAssignedSubmitting(true);
    try {
      const answers = activeAssigned.assessment.questions.map((q) => {
        if (q.format === 'multi_select') {
          return { questionId: q.id, selectedIndices: assignedMulti[q.id] || [] };
        }
        if (
          q.format === 'short_answer' ||
          q.format === 'scenario' ||
          q.format === 'practical' ||
          q.format === 'project'
        ) {
          return { questionId: q.id, answerText: (assignedText[q.id] || '').trim() };
        }
        return { questionId: q.id, selectedIndex: assignedSingle[q.id] };
      });
      const res = await api.submitAssignedAssessment(activeAssigned.assignment.id, answers);
      await onAssignedUpdated?.();
      setActiveAssigned(null);
      setStage('setup');
      if (res.submission.requiresManualReview && res.submission.status === 'Under Review') {
        onNotify?.('Assessment submitted and sent for instructor review.');
      } else {
        onNotify?.(`Assessment evaluated: ${res.submission.scorePercent}% (${res.submission.status}).`);
        onNavigateView('assessment-results');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit assigned assessment.');
    } finally {
      setAssignedSubmitting(false);
    }
  };

  // ========================
  // ASSESSMENT RESULTS VIEW
  // ========================
  if (mode === 'results') {
    const alreadyKnown = (gapReport?.items || []).filter((i) => i.status === 'Acquired');
    const needsImprovement = (gapReport?.items || []).filter(
      (i) => i.status === 'Needs Improvement',
    );
    const toLearn = (gapReport?.items || []).filter(
      (i) => i.status === 'Missing' || i.status === 'Not Assessed',
    );
    const scoreDelta =
      latestAttempt && previousAttempt
        ? latestAttempt.scorePercent - previousAttempt.scorePercent
        : null;

    return (
      <div className="space-y-6">
        <PageHeader
          sectionLabel="Step 3 · Assessment Results"
          title="Assessment Results"
          subtitle="Review your latest score, see how your skills compare over time, and open your learning path."
          breadcrumbs={[
            { label: 'Dashboard', onClick: () => onNavigateView('dashboard') },
            { label: 'Start Skill Test', onClick: () => onNavigateView('assessment') },
            { label: 'Results' },
          ]}
          onBack={() => onNavigateView('assessment')}
          backLabel="Back to Skill Test"
          actions={
            <button
              type="button"
              onClick={() => onNavigateView('assessment')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Retake Assessment
            </button>
          }
        />

        {!latestAttempt ? (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
            <ClipboardCheck className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              No assessment attempts recorded yet
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              Complete a skill test to see your detailed score, identify skill gaps, and unlock your personalised learning path.
            </p>
            <button
              type="button"
              onClick={() => onNavigateView('assessment')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <span>Begin Assessment</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>
        ) : (
          <>
            {/* Latest Score Summary */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-7 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
                      Latest Score: {latestAttempt.scorePercent}%
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums mt-0.5">
                      {latestAttempt.totalCorrect} of {latestAttempt.totalQuestions} questions correct ·{' '}
                      {new Date(latestAttempt.attemptedAt).toLocaleString()}
                    </p>
                    {latestAttempt.careerGoalTitle && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Role: {latestAttempt.careerGoalTitle}
                      </p>
                    )}
                  </div>
                </div>

                {scoreDelta !== null && (
                  <div
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums self-start sm:self-center ${
                      scoreDelta >= 0
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                        : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
                    }`}
                  >
                    {scoreDelta >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {scoreDelta >= 0 ? `+${scoreDelta}%` : `${scoreDelta}%`} vs previous attempt
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2">
                  <h4 className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                    Skills You Already Know ({alreadyKnown.length})
                  </h4>
                  {alreadyKnown.length === 0 ? (
                    <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                      None yet — keep building!
                    </p>
                  ) : (
                    <ul className="space-y-1 text-xs text-emerald-900 dark:text-emerald-100">
                      {alreadyKnown.map((item) => (
                        <li key={item.skillId}>{item.skillName}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-2">
                  <h4 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                    Needs Improvement ({needsImprovement.length})
                  </h4>
                  {needsImprovement.length === 0 ? (
                    <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                      None identified.
                    </p>
                  ) : (
                    <ul className="space-y-1 text-xs text-amber-900 dark:text-amber-100">
                      {needsImprovement.map((item) => (
                        <li key={item.skillId}>{item.skillName}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 space-y-2">
                  <h4 className="text-sm font-semibold text-blue-900 dark:text-blue-200">
                    Skills to Learn ({toLearn.length})
                  </h4>
                  {toLearn.length === 0 ? (
                    <p className="text-xs text-blue-800/80 dark:text-blue-300/80">
                      You have covered everything!
                    </p>
                  ) : (
                    <ul className="space-y-1 text-xs text-blue-900 dark:text-blue-100">
                      {toLearn.map((item) => (
                        <li key={item.skillId}>{item.skillName}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateView('roadmap')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  <span>View Learning Path</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateView('resources')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Explore Recommended Resources</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateView('assessment')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Retake Assessment</span>
                </button>
              </div>
            </section>

            {/* Skill Breakdown & Attempt Comparison */}
            {latestAttempt.skillScores && latestAttempt.skillScores.length > 0 && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                  Skill Score Breakdown
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {latestAttempt.skillScores.map((sc) => {
                    const prevScore = previousAttempt?.skillScores?.find(
                      (p) => p.skillId === sc.skillId,
                    );
                    const diff = prevScore ? sc.scorePercent - prevScore.scorePercent : null;
                    return (
                      <div
                        key={sc.skillId}
                        className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm"
                      >
                        <div>
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {sc.skillName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {sc.correct}/{sc.total} correct · Level {sc.effectiveLevel}/5
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          {diff !== null && (
                            <span
                              className={`text-xs font-medium tabular-nums ${
                                diff > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : diff < 0
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-slate-500'
                              }`}
                            >
                              {diff > 0 ? `+${diff}%` : `${diff}%`} vs prev
                            </span>
                          )}
                          <span className="font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                            {sc.scorePercent}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Complete History Table */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                  Assessment History ({history.length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-4 font-medium">Attempt</th>
                      <th className="py-2 pr-4 font-medium">Date</th>
                      <th className="py-2 pr-4 font-medium">Role</th>
                      <th className="py-2 pr-4 font-medium">Score</th>
                      <th className="py-2 font-medium">Skills Evaluated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {history.map((att, idx) => (
                      <tr key={att.id}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {idx === 0 ? 'Latest' : `#${history.length - idx}`}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                          {new Date(att.attemptedAt).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">
                          <div>{att.assessmentTitle || att.careerGoalTitle || '—'}</div>
                          {att.evaluatorName && (
                            <div className="text-[11px] text-slate-500">
                              Evaluated by {att.evaluatorName}
                            </div>
                          )}
                          {att.feedback && (
                            <div className="text-[11px] text-blue-700 dark:text-blue-400 mt-0.5">
                              Feedback: {att.feedback}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap tabular-nums">
                          {att.scorePercent}% ({att.totalCorrect}/{att.totalQuestions})
                        </td>
                        <td className="py-2.5 text-xs text-slate-500 dark:text-slate-400">
                          {att.skillsEvaluated.join(', ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    );
  }

  // ========================
  // ASSESSMENT SETUP / TEST
  // ========================
  const currentQuestion = questions[currentIndex] || null;
  const progressPercent =
    questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        sectionLabel="Step 2 · Start Skill Test"
        title="Start Skill Test"
        subtitle={
          stage === 'setup'
            ? 'Check your current knowledge so we can build the right learning sequence for you.'
            : `${selectedCareer?.title || 'Skill Test'} · Question ${currentIndex + 1} of ${questions.length}`
        }
        breadcrumbs={[
          { label: 'Dashboard', onClick: () => onNavigateView('dashboard') },
          { label: 'Start Skill Test' },
        ]}
        onBack={stage === 'testing' || stage === 'assigned' ? () => setStage('setup') : onBack}
        backLabel={stage === 'testing' || stage === 'assigned' ? 'Back to Setup' : 'Back'}
        actions={
          latestAttempt && stage === 'setup' ? (
            <button
              type="button"
              onClick={() => onNavigateView('assessment-results')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <History className="w-4 h-4" />
              View Latest Results
            </button>
          ) : undefined
        }
      />

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {stage === 'setup' && assignedAssessments.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/60 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Assigned Assessments ({assignedAssessments.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Complete tests assigned to you. Evaluations automatically update your skills and learning path.
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {assignedAssessments.map((item) => {
              const { assignment, assessment, latestSubmission } = item;
              const status = assignment.status;
              const canAttempt =
                (status === 'Assigned' ||
                  status === 'Scheduled' ||
                  status === 'In Progress' ||
                  status === 'Failed' ||
                  status === 'Evaluated') &&
                assignment.attemptsUsed < assignment.maxAttempts;
              const isExpanded = expandedFeedbackId === assignment.id;
              return (
                <div key={assignment.id} className="py-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                          {assessment.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {status}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {assessment.difficulty} · {assessment.questions.length} Q · Pass {assessment.passingScore}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Attempts: {assignment.attemptsUsed}/{assignment.maxAttempts}
                        {assignment.dueDate && ` · Due ${new Date(assignment.dueDate).toLocaleDateString()}`}
                        {latestSubmission && ` · Latest: ${latestSubmission.scorePercent}%`}
                      </p>
                      {(assignment.instructions || assessment.instructions) && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {assignment.instructions || assessment.instructions}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {latestSubmission && (
                        <button
                          type="button"
                          onClick={() => setExpandedFeedbackId(isExpanded ? null : assignment.id)}
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {isExpanded ? 'Hide Details' : 'View Feedback'}
                        </button>
                      )}
                      {canAttempt && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => handleStartAssigned(item)}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                        >
                          <span>{status === 'In Progress' ? 'Continue' : assignment.attemptsUsed > 0 ? 'Retry' : 'Start'}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {isExpanded && latestSubmission && (
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-2 text-xs">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        Submission Status: {latestSubmission.status} · Score: {latestSubmission.scorePercent}% ({latestSubmission.totalMarksEarned}/{latestSubmission.totalMarksPossible} marks)
                      </p>
                      {latestSubmission.evaluatorName && (
                        <p className="text-slate-600 dark:text-slate-300">
                          Evaluated by {latestSubmission.evaluatorName} on{' '}
                          {latestSubmission.evaluatedAt
                            ? new Date(latestSubmission.evaluatedAt).toLocaleString()
                            : '—'}
                        </p>
                      )}
                      {latestSubmission.feedback && (
                        <p className="text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-700">
                          {latestSubmission.feedback}
                        </p>
                      )}
                      {latestSubmission.skillImpact && latestSubmission.skillImpact.length > 0 && (
                        <ul className="space-y-1 pt-1">
                          {latestSubmission.skillImpact.map((imp) => (
                            <li key={imp.skillId} className="text-slate-600 dark:text-slate-300">
                              <span className="font-medium text-slate-900 dark:text-slate-100">
                                {imp.skillName}
                              </span>
                              : Level {imp.previousLevel} → {imp.newEffectiveLevel}/5 ({imp.scorePercent}%)
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {stage === 'assigned' && activeAssigned && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="space-y-1 border-b border-slate-100 dark:border-slate-800 pb-4">
            <h3 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
              {activeAssigned.assessment.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeAssigned.assessment.questions.length} question(s) · Total {activeAssigned.assessment.totalMarks} marks · Passing {activeAssigned.assessment.passingScore}%
            </p>
            {(activeAssigned.assignment.instructions || activeAssigned.assessment.instructions) && (
              <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                {activeAssigned.assignment.instructions || activeAssigned.assessment.instructions}
              </p>
            )}
          </div>

          <div className="space-y-5">
            {activeAssigned.assessment.questions.map((q, idx) => (
              <div
                key={q.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-blue-700 dark:text-blue-400">
                    Q{idx + 1} · {q.skillName}
                  </span>
                  <span className="text-slate-500 capitalize">
                    {q.format.replace('_', ' ')} · {q.marks} marks
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{q.prompt}</p>
                {q.rubricGuide && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Guidance: {q.rubricGuide}
                  </p>
                )}

                {(q.format === 'mcq' || q.format === 'true_false') && q.options && (
                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const selected = assignedSingle[q.id] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => setAssignedSingle((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className={`w-full text-left px-3.5 py-2.5 text-sm rounded-lg border cursor-pointer ${
                            selected
                              ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 text-blue-900 dark:text-blue-100 font-medium'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {q.format === 'multi_select' && q.options && (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-500">Select all that apply.</p>
                    {q.options.map((opt, optIdx) => {
                      const current = assignedMulti[q.id] || [];
                      const selected = current.includes(optIdx);
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() =>
                            setAssignedMulti((prev) => {
                              const prevArr = prev[q.id] || [];
                              return {
                                ...prev,
                                [q.id]: selected
                                  ? prevArr.filter((i) => i !== optIdx)
                                  : [...prevArr, optIdx],
                              };
                            })
                          }
                          className={`w-full text-left px-3.5 py-2.5 text-sm rounded-lg border cursor-pointer ${
                            selected
                              ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 text-blue-900 dark:text-blue-100 font-medium'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {(q.format === 'short_answer' ||
                  q.format === 'scenario' ||
                  q.format === 'practical' ||
                  q.format === 'project') && (
                  <textarea
                    rows={q.format === 'short_answer' ? 3 : 5}
                    value={assignedText[q.id] || ''}
                    onChange={(e) =>
                      setAssignedText((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="Write your response here..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={assignedSubmitting}
              onClick={handleSubmitAssigned}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {assignedSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{assignedSubmitting ? 'Submitting...' : 'Submit Assigned Assessment'}</span>
            </button>
            <button
              type="button"
              disabled={assignedSubmitting}
              onClick={() => {
                setActiveAssigned(null);
                setStage('setup');
              }}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {stage === 'setup' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 max-w-2xl space-y-6">
          <div className="space-y-1.5">
            <h3 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
              Choose your target role
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Your answers are saved automatically as you move between questions. You will see a full results breakdown right after submitting.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="test-career"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Target Career Role
            </label>
            <select
              id="test-career"
              value={selectedCareerId}
              onChange={(e) => setSelectedCareerId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {careers.map((career) => (
                <option key={career.id} value={career.id}>
                  {career.title}
                </option>
              ))}
            </select>
            {selectedCareer && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Covers {selectedCareer.requiredSkills.length} key skills for {selectedCareer.title}.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={loading}
              onClick={handleStartTest}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Loading questions...' : 'Begin Assessment'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('profile')}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
            >
              Edit Profile First
            </button>
          </div>
        </section>
      )}

      {stage === 'testing' && currentQuestion && (
        <div className="space-y-5">
          {/* Progress Bar & Question Navigator */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  Question {currentIndex + 1} of {questions.length}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {answeredCount} of {questions.length} answered ({progressPercent}%)
                  {unansweredIndices.length > 0 && ` · ${unansweredIndices.length} unanswered`}
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetTest}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer self-start sm:self-auto"
              >
                Restart Test
              </button>
            </div>

            <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-700 dark:bg-blue-500 rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* Compact Question Jump Pills */}
            <div className="flex flex-wrap gap-1.5" aria-label="Question navigator">
              {questions.map((q, idx) => {
                const answered = isQuestionAnswered(q);
                const active = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setConfirmSubmitOpen(false);
                    }}
                    aria-label={`Go to question ${idx + 1}${answered ? ' (answered)' : ' (unanswered)'}`}
                    className={`w-8 h-8 rounded-lg text-xs font-medium tabular-nums border transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-700 text-white border-blue-700'
                        : answered
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Active Question Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                {skillNameMap.get(currentQuestion.skillId) || 'Skill Check'}
              </p>
              <h3 className="text-base sm:text-lg font-medium text-slate-900 dark:text-slate-100 leading-snug">
                {currentQuestion.prompt}
              </h3>
              {(currentQuestion.questionType || 'mcq') === 'multi_select' && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select all answers that apply.
                </p>
              )}
            </div>

            {(currentQuestion.questionType || 'mcq') === 'short_answer' ? (
              <textarea
                rows={4}
                value={textAnswers[currentQuestion.id] || ''}
                onChange={(e) =>
                  setTextAnswers((prev) => ({
                    ...prev,
                    [currentQuestion.id]: e.target.value,
                  }))
                }
                placeholder="Write a brief answer..."
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            ) : (
              <div className="space-y-2.5">
                {currentQuestion.options.map((opt, optIdx) => {
                  const qType = currentQuestion.questionType || 'mcq';
                  const selected =
                    qType === 'multi_select'
                      ? (multiAnswers[currentQuestion.id] || []).includes(optIdx)
                      : singleAnswers[currentQuestion.id] === optIdx;
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => {
                        if (qType === 'multi_select') {
                          toggleMultiOption(currentQuestion.id, optIdx);
                        } else {
                          setSingleAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: optIdx,
                          }));
                        }
                      }}
                      className={`w-full text-left px-4 py-3 text-sm rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 text-blue-900 dark:text-blue-100 font-medium'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Previous / Next / Review Controls */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => {
                  setCurrentIndex((i) => Math.max(0, i - 1));
                  setConfirmSubmitOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowLeft className="w-4 h-4" />
                Previous
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                {unansweredIndices.length > 0 && currentIndex === questions.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setCurrentIndex(unansweredIndices[0])}
                    className="px-3.5 py-2 text-xs sm:text-sm font-medium border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                  >
                    Review Unanswered ({unansweredIndices.length})
                  </button>
                )}

                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
                  >
                    Next
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmSubmitOpen(true)}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
                  >
                    Submit Assessment
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Inline Submission Confirmation Panel */}
          {confirmSubmitOpen && (
            <section className="bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800 rounded-xl p-5 space-y-3">
              <h4 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                Ready to submit your assessment?
              </h4>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                You answered <span className="font-semibold tabular-nums">{answeredCount}</span> of{' '}
                <span className="font-semibold tabular-nums">{questions.length}</span> questions.
                {unansweredIndices.length > 0 && (
                  <>
                    {' '}
                    <span className="font-medium text-amber-800 dark:text-amber-300">
                      {unansweredIndices.length} question(s) are still unanswered
                    </span>{' '}
                    and will be marked incorrect if you submit now.
                  </>
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmSubmit}
                  className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submitting ? 'Submitting...' : 'Confirm & Submit'}</span>
                </button>
                {unansweredIndices.length > 0 && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setConfirmSubmitOpen(false);
                      setCurrentIndex(unansweredIndices[0]);
                    }}
                    className="px-4 py-2 text-sm font-medium border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                  >
                    Go to Question {unansweredIndices[0] + 1}
                  </button>
                )}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmSubmitOpen(false)}
                  className="px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
