import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import {
  getAssessmentAssignments,
  getLearners,
  getLmsCatalog,
  getSkills,
  getTutorHistory,
  saveTutorHistory,
} from '../store.ts';
import type { TutorMessage } from '../types.ts';
import { analyzeSkillGaps } from './member2.ts';
import { generateLearningPath } from './member3.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function listTutorHistory(userId: string): TutorMessage[] {
  return getTutorHistory()
    .filter((m) => m.userId === userId)
    .slice(-60);
}

export function clearTutorHistory(userId: string): void {
  saveTutorHistory(getTutorHistory().filter((m) => m.userId !== userId));
}

export async function askAiLearningTutor(input: {
  userId: string;
  learnerId: string;
  question: string;
  courseId?: string;
  lessonId?: string;
}): Promise<{
  reply?: TutorMessage;
  history?: TutorMessage[];
  error?: string;
  status?: number;
}> {
  const question = (input.question || '').trim();
  if (!question) return { error: 'Please enter a question.', status: 400 };

  const learner = getLearners().find((l) => l.id === input.learnerId);
  const catalog = getLmsCatalog();
  const skillMap = new Map(getSkills().map((s) => [s.id, s.name]));
  const activeAssignments = getAssessmentAssignments().filter(
    (a) => (a.userId === input.userId || a.learnerId === input.learnerId) && a.status === 'In Progress',
  );
  const hasActiveRestrictedAssessment = activeAssignments.length > 0;

  let lessonContext = '';
  const references: string[] = [];
  if (input.courseId) {
    const course = catalog.courses.find((c) => c.id === input.courseId);
    if (course) {
      references.push(`Course: ${course.title}`);
      const lesson = course.modules.flatMap((m) => m.lessons).find((l) => l.id === input.lessonId);
      if (lesson) {
        references.push(`Lesson: ${lesson.title}`);
        lessonContext = `Currently open lesson: "${lesson.title}" in "${course.title}". Summary: ${lesson.summary}. Key concepts: ${lesson.keyPoints.join('; ')}.`;
      } else {
        lessonContext = `Currently viewing course: "${course.title}". Description: ${course.description}.`;
      }
    }
  }

  const gapReport = analyzeSkillGaps(input.learnerId);
  const roadmap = generateLearningPath(input.learnerId);
  const topGaps = (gapReport?.items || [])
    .filter((i) => i.status !== 'Acquired')
    .slice(0, 5)
    .map((i) => `${i.skillName} (${i.status}, ${i.currentLevel}/${i.requiredLevel})`);
  const nextStages = (roadmap?.stages || [])
    .filter((s) => s.status !== 'Completed')
    .slice(0, 4)
    .map((s) => `${s.stageNumber}. ${s.skillName}`);

  if (topGaps.length > 0) references.push(`Skill Gap Report (${gapReport?.careerGoalTitle || 'Target Role'})`);
  if (nextStages.length > 0) references.push('Personalised Learning Roadmap');

  const now = new Date().toISOString();
  const userMsg: TutorMessage = {
    id: `tmsg_${crypto.randomUUID().slice(0, 8)}`,
    userId: input.userId,
    learnerId: input.learnerId,
    role: 'user',
    text: question,
    courseId: input.courseId,
    lessonId: input.lessonId,
    source: 'gemini',
    createdAt: now,
  };

  // Anti-cheating guardrail during an active restricted assessment
  if (
    hasActiveRestrictedAssessment &&
    /\b(answer|correct option|solution|solve|cheat|give me the key)\b/i.test(question)
  ) {
    const guardedMsg: TutorMessage = {
      id: `tmsg_${crypto.randomUUID().slice(0, 8)}`,
      userId: input.userId,
      learnerId: input.learnerId,
      role: 'assistant',
      text: 'You currently have an assessment in progress, so I cannot reveal direct answers or solutions. I can explain the underlying concept, walk through a different example, or help you review prerequisites instead.',
      courseId: input.courseId,
      lessonId: input.lessonId,
      source: 'knowledge_base',
      references,
      createdAt: new Date().toISOString(),
    };
    const all = getTutorHistory();
    all.push(userMsg, guardedMsg);
    saveTutorHistory(all);
    return { reply: guardedMsg, history: listTutorHistory(input.userId) };
  }

  const ai = getGeminiClient();
  if (!ai) {
    return {
      error:
        'AI tutor model is not configured yet (missing server GEMINI_API_KEY). Add GEMINI_API_KEY in Settings > Secrets to enable live AI tutoring.',
      status: 503,
    };
  }

  const systemInstruction = [
    'You are the SkillPath AI Learning Tutor helping an engineering learner understand concepts step by step.',
    'Be concise, clear, encouraging, and grounded in the learner context provided.',
    'Never reveal direct answers to an active restricted assessment.',
    hasActiveRestrictedAssessment
      ? 'IMPORTANT: The learner currently has an assessment in progress. Refuse to solve test items or provide answer keys; only teach general concepts.'
      : '',
    `Learner name: ${learner?.name || 'Learner'}. Target role: ${gapReport?.careerGoalTitle || 'Not set'}.`,
    `Top skill gaps: ${topGaps.join(', ') || 'None identified yet'}.`,
    `Upcoming roadmap stages: ${nextStages.join(', ') || 'All complete'}.`,
    lessonContext,
    learner?.assessmentHistory?.[0]
      ? `Latest assessment: ${learner.assessmentHistory[0].scorePercent}% covering ${learner.assessmentHistory[0].skillsEvaluated.map((s) => skillMap.get(s) || s).join(', ')}.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: question,
      system_instruction: systemInstruction,
      store: false,
    });
    const text = interaction.output_text?.trim() || 'I could not generate an explanation right now. Please try rephrasing your question.';
    const assistantMsg: TutorMessage = {
      id: `tmsg_${crypto.randomUUID().slice(0, 8)}`,
      userId: input.userId,
      learnerId: input.learnerId,
      role: 'assistant',
      text,
      courseId: input.courseId,
      lessonId: input.lessonId,
      source: 'gemini',
      references,
      createdAt: new Date().toISOString(),
    };
    const all = getTutorHistory();
    all.push(userMsg, assistantMsg);
    if (all.length > 2000) all.splice(0, all.length - 2000);
    saveTutorHistory(all);
    return { reply: assistantMsg, history: listTutorHistory(input.userId) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach AI tutor service.';
    return { error: `AI Tutor request failed: ${msg}`, status: 502 };
  }
}
