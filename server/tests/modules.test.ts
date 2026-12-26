import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../../server.ts';
import {
  analyzeDependencyGraph,
  createProposedRelationship,
  extractSkillsFromText,
  listSkills,
  updateRelationshipStatus,
} from '../services/member1.ts';
import {
  analyzeSkillGaps,
  compareCareers,
  createLearner,
  getQuestionsForCareerOrSkill,
  submitAssessment,
} from '../services/member2.ts';
import {
  generateLearningPath,
  recommendCourses,
  updateLearningProgress,
} from '../services/member3.ts';
import {
  hashPassword,
  loginDemoUser,
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPasswordWithToken,
  revokeToken,
  validateEmailAddress,
  verifyPassword,
  verifyToken,
} from '../services/auth.ts';
import { listDatasets } from '../services/datasets.ts';
import { askProjectAssistant } from '../services/assistant.ts';
import { getLmsWorkspace } from '../services/lms.ts';
import { getLmsCatalog } from '../store.ts';
import { generateTotpCode, resetRateLimitsForTests } from '../services/security.ts';

const SKILLS_FILE = path.resolve(process.cwd(), 'server/data/skills.json');
const CAREERS_FILE = path.resolve(process.cwd(), 'server/data/careers.json');
const LEARNERS_FILE = path.resolve(process.cwd(), 'server/data/learners.json');
const RELS_FILE = path.resolve(process.cwd(), 'server/data/relationships.json');
const USERS_FILE = path.resolve(process.cwd(), 'server/data/users.json');
const COURSES_FILE = path.resolve(process.cwd(), 'server/data/courses.json');
const ACTIVITY_FILE = path.resolve(process.cwd(), 'server/data/activity.json');
const LMS_PROGRESS_FILE = path.resolve(process.cwd(), 'server/data/lms_progress.json');

test('Member 1: Knowledge base loads rotating equipment skills and secondary domain', () => {
  const all = listSkills();
  assert.ok(all.length >= 12);
  const names = new Set(all.map((s) => s.name));
  assert.ok(names.has('Equipment Identification'));
  assert.ok(names.has('Equipment Parts and Operation'));
  assert.ok(names.has('Abnormal Performance Recognition'));
  assert.ok(names.has('Troubleshooting'));
  assert.ok(names.has('Equipment Maintenance'));
});

test('Member 1: NLP extraction identifies exact, alias, and phrase-overlap skills', () => {
  const sample =
    'Technician must perform LOTO before centrifugal pump nameplate reading, inspect mechanical seals and bearings, detect cavitation noise, and complete root cause analysis and pump overhaul.';
  const result = extractSkillsFromText(sample);
  assert.ok(result.matches.length >= 4);
  const matchedIds = new Set(result.matches.map((m) => m.skillId));
  assert.ok(matchedIds.has('rem_safety_loto'));
  assert.ok(matchedIds.has('rem_parts_ops'));
  assert.ok(matchedIds.has('rem_abnormal_perf'));
  assert.ok(matchedIds.has('rem_troubleshooting'));
});

test('Member 1: Approved dependency graph is a valid DAG and detects cycles when a cyclic edge is approved', () => {
  const relBackup = fs.readFileSync(RELS_FILE, 'utf-8');
  try {
    const graph = analyzeDependencyGraph('Rotating Equipment Maintenance');
    assert.equal(graph.analysis.isValidDag, true);
    assert.equal(graph.analysis.cycleDetected, false);
    assert.ok(graph.analysis.topologicalOrder.length === graph.nodes.length);
    assert.ok(graph.pendingEdges.length > 0);

    const proposed = createProposedRelationship({
      sourceId: 'rem_maintenance',
      targetId: 'rem_equip_id',
      evidence: 'Test cyclic edge',
    });
    assert.ok(proposed.created);
    const updated = updateRelationshipStatus(proposed.created!.id, 'approved');
    assert.ok(updated);
    const cyclicGraph = analyzeDependencyGraph('Rotating Equipment Maintenance');
    assert.equal(cyclicGraph.analysis.isValidDag, false);
    assert.equal(cyclicGraph.analysis.cycleDetected, true);
    assert.ok(cyclicGraph.analysis.cyclePath.length >= 3);
  } finally {
    fs.writeFileSync(RELS_FILE, relBackup, 'utf-8');
  }
});

test('Member 2 & 3 End-to-End: Learner creation, assessment, gap calculation, topological roadmap, TF-IDF courses, and progress tracking', () => {
  const learnersBackup = fs.readFileSync(LEARNERS_FILE, 'utf-8');
  try {
    const learner = createLearner({
      name: 'Test Rotating Engineer',
      educationLevel: 'B.Tech Mechanical',
      interests: ['Pumps', 'Reliability'],
      careerGoalId: 'career_rotating_maint_tech',
      preferredLearningStyle: 'Hands-on Labs',
      hoursPerWeek: 10,
      targetWeeks: 8,
      skills: [
        { skillId: 'rem_safety_loto', selfAssessedLevel: 4 },
        { skillId: 'rem_equip_id', selfAssessedLevel: 3 },
        { skillId: 'rem_parts_ops', selfAssessedLevel: 2 },
      ],
    });

    const questions = getQuestionsForCareerOrSkill({ skillId: 'rem_equip_id' });
    assert.ok(questions.length >= 2);
    const quizResult = submitAssessment({
      learnerId: learner.id,
      answers: questions.map((q) => ({ questionId: q.id, selectedIndex: 1 })),
    });
    assert.ok(quizResult);
    assert.equal(quizResult!.totalCorrect, questions.length);
    assert.equal(quizResult!.attempt.totalQuestions, questions.length);

    const gapReport = analyzeSkillGaps(learner.id);
    assert.ok(gapReport);
    assert.ok(gapReport!.notAssessedCount >= 2);
    assert.ok(gapReport!.notAssessedCount + gapReport!.missingCount >= 2);
    assert.ok(gapReport!.readinessScore > 0 && gapReport!.readinessScore < 100);
    assert.ok(gapReport!.items.some((i) => i.evidenceLabel === 'Quiz-assessed'));

    const roadmap = generateLearningPath(learner.id);
    assert.ok(roadmap);
    assert.equal(roadmap!.isValidTopologicalOrder, true);
    const orderIdx = new Map(roadmap!.stages.map((s) => [s.skillId, s.stageNumber]));
    if (orderIdx.has('rem_parts_ops') && orderIdx.has('rem_abnormal_perf')) {
      assert.ok(orderIdx.get('rem_parts_ops')! < orderIdx.get('rem_abnormal_perf')!);
    }
    if (orderIdx.has('rem_abnormal_perf') && orderIdx.has('rem_troubleshooting')) {
      assert.ok(orderIdx.get('rem_abnormal_perf')! < orderIdx.get('rem_troubleshooting')!);
    }
    if (orderIdx.has('rem_troubleshooting') && orderIdx.has('rem_maintenance')) {
      assert.ok(orderIdx.get('rem_troubleshooting')! < orderIdx.get('rem_maintenance')!);
    }

    const recs = recommendCourses({ query: 'cavitation impeller mechanical seal', limit: 3 });
    assert.ok(recs.length === 3);
    assert.ok(recs[0].relevanceScore > 0);
    assert.ok(typeof recs[0].course.url === 'string' && recs[0].course.url!.startsWith('https://'));
    assert.ok(recs[0].reason.length > 0);

    const comparison = compareCareers('career_rotating_maint_tech', 'career_reliability_specialist', learner.id);
    assert.ok(comparison);
    assert.ok(comparison!.commonCount >= 3);

    const firstStageSkill = roadmap!.stages[0].skillId;
    const updatedLearner = updateLearningProgress({
      learnerId: learner.id,
      skillId: firstStageSkill,
      status: 'Completed',
    });
    assert.ok(updatedLearner);
    const updatedRoadmap = generateLearningPath(learner.id);
    assert.ok(updatedRoadmap!.completionPercentage > 0);
  } finally {
    fs.writeFileSync(LEARNERS_FILE, learnersBackup, 'utf-8');
  }
});

test('Authentication & Password Reset: Multi-domain direct email registration, login, scrypt hashing, reset token flow, and RBAC demo login', () => {
  const usersBackup = fs.readFileSync(USERS_FILE, 'utf-8');
  const learnersBackup = fs.readFileSync(LEARNERS_FILE, 'utf-8');
  try {
    const sampleSecret = 'TestPass_987!';
    const nextSecret = 'UpdatedPass_456!';
    const hashed = hashPassword(sampleSecret);
    assert.equal(verifyPassword(sampleSecret, hashed), true);
    assert.equal(verifyPassword('WrongPass', hashed), false);

    // Multi-domain email syntax validation (@gmail.com, .ac.in, .edu, etc.)
    assert.equal(validateEmailAddress('student.review@bmsce.ac.in').valid, true);
    assert.equal(validateEmailAddress('student.review@example.edu').valid, true);
    assert.equal(validateEmailAddress('studentreview@gmail.com').valid, true);
    assert.equal(validateEmailAddress('not-an-email').valid, false);
    assert.equal(validateEmailAddress('user@nodot').valid, false);
    assert.equal(validateEmailAddress('bad..dots@gmail.com').valid, false);
    assert.equal(validateEmailAddress('user name@college.ac.in').valid, false);

    // Reject malformed email and short password
    const invalidEmailReg = registerUser({
      email: 'not-an-email',
      password: sampleSecret,
      displayName: 'Review Student',
      role: 'student',
    });
    assert.ok(invalidEmailReg.error);

    const shortPwReg = registerUser({
      email: 'studentreview@college.ac.in',
      password: '123',
      displayName: 'Review Student',
      role: 'student',
    });
    assert.ok(shortPwReg.error);

    // Direct email + password registration succeeds for .ac.in and other valid domains
    const testEmail = 'studentreview@college.ac.in';
    const reg = registerUser({
      email: testEmail,
      password: sampleSecret,
      displayName: 'Review Student',
      educationLevel: 'Undergraduate',
      department: 'Computer Science and Engineering',
      interests: ['Machine Learning'],
      careerGoalId: 'career_ml_engineer',
      customTargetRole: 'AI/ML Engineer',
      role: 'student',
    });
    assert.ok(reg.user && reg.token && reg.learner);
    assert.equal(reg.user!.role, 'student');
    assert.equal(reg.user!.emailVerified, false);
    assert.equal(reg.user!.profileCompleted, true);
    assert.equal(reg.learner!.careerGoalId, 'career_ml_engineer');
    assert.equal(reg.learner!.customTargetRole, 'AI/ML Engineer');

    // Duplicate registration is rejected
    const duplicateReg = registerUser({
      email: testEmail,
      password: sampleSecret,
      displayName: 'Duplicate Student',
      role: 'student',
    });
    assert.ok(duplicateReg.error);

    const verified = verifyToken(reg.token!);
    assert.ok(verified);
    assert.equal(verified!.role, 'student');
    assert.equal(verified!.learnerId, reg.learner!.id);

    const badLogin = loginUser({ email: testEmail, password: 'incorrect' });
    assert.ok(badLogin.error);

    const firstLogin = loginUser({ email: testEmail, password: sampleSecret });
    assert.ok(firstLogin.token);

    // Forgot & Reset Password (single-use token)
    const resetReq = requestPasswordReset(testEmail);
    assert.ok(resetReq.resetToken);
    const resetRes = resetPasswordWithToken(resetReq.resetToken!, nextSecret);
    assert.equal(resetRes.success, true);

    // Token cannot be reused
    const reuseRes = resetPasswordWithToken(resetReq.resetToken!, 'AnotherPass_123!');
    assert.ok(reuseRes.error);

    const goodLogin = loginUser({ email: testEmail, password: nextSecret });
    assert.ok(goodLogin.token);

    revokeToken(goodLogin.token!);
    assert.equal(verifyToken(goodLogin.token!), null);

    const studentDemo = loginDemoUser('student');
    const profDemo = loginDemoUser('professor');
    const adminDemo = loginDemoUser('admin');
    assert.equal(studentDemo?.user.role, 'student');
    assert.equal(profDemo?.user.role, 'professor');
    assert.equal(adminDemo?.user.role, 'admin');
  } finally {
    fs.writeFileSync(USERS_FILE, usersBackup, 'utf-8');
    fs.writeFileSync(LEARNERS_FILE, learnersBackup, 'utf-8');
  }
});

test('HTTP RBAC & Governance Routes: Enforces 401/403 for students and allows admin/professor operations', async () => {
  const coursesBackup = fs.readFileSync(COURSES_FILE, 'utf-8');
  const activityBackup = fs.readFileSync(ACTIVITY_FILE, 'utf-8');
  const relsBackup = fs.readFileSync(RELS_FILE, 'utf-8');

  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const studentToken = loginDemoUser('student')!.token;
    const profToken = loginDemoUser('professor')!.token;
    const adminToken = loginDemoUser('admin')!.token;

    // Unauthenticated access to protected route returns 401
    const unauthRes = await fetch(`${baseUrl}/api/admin/users`);
    assert.equal(unauthRes.status, 401);

    // Student cannot access Admin users or add Admin courses (403)
    const studentAdminRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(studentAdminRes.status, 403);

    // Student cannot run professor test suite or propose graph edges (403)
    const studentGraphRes = await fetch(`${baseUrl}/api/graph/relationships/rel_10_pending`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ status: 'approved' }),
    });
    assert.equal(studentGraphRes.status, 403);

    // Professor CAN approve/reset graph edge status
    const profGraphRes = await fetch(`${baseUrl}/api/graph/relationships/rel_10_pending`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${profToken}`,
      },
      body: JSON.stringify({ status: 'pending' }),
    });
    assert.equal(profGraphRes.status, 200);

    // Admin CAN list users and add verified course
    const adminUsersRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminUsersRes.status, 200);
    const adminUsersJson = (await adminUsersRes.json()) as { users: Array<{ role: string }> };
    assert.ok(adminUsersJson.users.length >= 3);

    const addCourseRes = await fetch(`${baseUrl}/api/admin/courses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        title: 'API Verified Centrifugal Pump Reliability',
        provider: 'Reliability Engineering OpenCourse',
        domain: 'Rotating Equipment Maintenance',
        description: 'Covers pump hydraulics, NPSH, cavitation diagnostics, and maintenance checklists.',
        skillsCovered: ['rem_abnormal_perf', 'rem_maintenance'],
        tags: ['pump', 'cavitation', 'reliability'],
        difficulty: 'Intermediate',
        durationHours: 8,
        url: 'https://example.org/verified-pump-course',
      }),
    });
    assert.equal(addCourseRes.status, 201);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.writeFileSync(COURSES_FILE, coursesBackup, 'utf-8');
    fs.writeFileSync(ACTIVITY_FILE, activityBackup, 'utf-8');
    fs.writeFileSync(RELS_FILE, relsBackup, 'utf-8');
  }
});

test('Datasets & Project Knowledge Assistant: Sanitized dataset catalog, grounded citations, follow-up context, and refusal', () => {
  const datasets = listDatasets();
  assert.equal(datasets.length, 5);
  const assessmentCatalog = datasets.find((d) => d.id === 'assessments');
  assert.ok(assessmentCatalog);
  assert.equal('correctIndex' in assessmentCatalog!.records[0], false);

  const dagAns = askProjectAssistant('What is a DAG and why is topological sorting used?');
  assert.equal(dagAns.grounded, true);
  assert.ok(dagAns.citations.length >= 1);
  assert.ok(dagAns.citations[0].excerpt.length > 20);
  assert.match(dagAns.answer, /Directed Acyclic Graph|topological/i);

  const followUp = askProjectAssistant('Explain more details about it', [
    { role: 'user', text: 'How does Member 2 calculate proficiency?' },
  ]);
  assert.equal(followUp.grounded, true);
  assert.match(followUp.answer, /proficiency|assessment|effective/i);

  const unsupported = askProjectAssistant('How do we configure Kubernetes horizontal pod autoscaling?');
  assert.equal(unsupported.grounded, false);
  assert.match(unsupported.answer, /not documented or not yet implemented/i);
});

test('LMS Gamification & Placement Prep: Idempotent XP, lessons, assignments, daily challenge, aptitude, technical rounds, and mock interviews', async () => {
  const lmsBackup = fs.readFileSync(LMS_PROGRESS_FILE, 'utf-8');
  const activityBackup = fs.readFileSync(ACTIVITY_FILE, 'utf-8');

  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const demoStudent = loginDemoUser('student')!;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${demoStudent.token}`,
    };

    const lmsRes = await fetch(`${baseUrl}/api/lms/workspace/${demoStudent.user.learnerId}`, { headers });
    assert.equal(lmsRes.status, 200);
    const lmsJson = (await lmsRes.json()) as { progress: { xp: number }; courses: Array<{ id: string }> };
    const initialXp = lmsJson.progress.xp;
    assert.ok(lmsJson.courses.length >= 3);

    // Wrong check answer should return 400 without awarding XP
    const wrongLesson = await fetch(`${baseUrl}/api/lms/lessons/complete`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        learnerId: demoStudent.user.learnerId,
        courseId: 'crs_rem_fundamentals',
        lessonId: 'les_rem_1_3',
        checkAnswerIndex: 2,
      }),
    });
    assert.equal(wrongLesson.status, 400);
    const wrongJson = (await wrongLesson.json()) as { error: string };
    assert.match(wrongJson.error, /incorrect/i);

    // Correct check answer awards XP once (idempotent on repeat)
    const okLesson = await fetch(`${baseUrl}/api/lms/lessons/complete`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        learnerId: demoStudent.user.learnerId,
        courseId: 'crs_rem_fundamentals',
        lessonId: 'les_rem_1_3',
        checkAnswerIndex: 0,
      }),
    });
    assert.equal(okLesson.status, 200);
    const okJson = (await okLesson.json()) as {
      lessonTitle: string;
      awardedXp: number;
      workspace: { progress: { xp: number } };
    };
    assert.ok(okJson.awardedXp > 0);
    const xpAfterLesson = okJson.workspace.progress.xp;
    assert.equal(xpAfterLesson, initialXp + okJson.awardedXp);

    const repeatLesson = await fetch(`${baseUrl}/api/lms/lessons/complete`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        learnerId: demoStudent.user.learnerId,
        courseId: 'crs_rem_fundamentals',
        lessonId: 'les_rem_1_3',
        checkAnswerIndex: 0,
      }),
    });
    assert.equal(repeatLesson.status, 200);
    const repeatJson = (await repeatLesson.json()) as {
      awardedXp: number;
      workspace: { progress: { xp: number } };
    };
    assert.equal(repeatJson.awardedXp, 0);
    assert.equal(repeatJson.workspace.progress.xp, xpAfterLesson);

    // Placement workspace + Mock interview rubric scoring
    const placeRes = await fetch(`${baseUrl}/api/placement/workspace/${demoStudent.user.learnerId}`, {
      headers,
    });
    assert.equal(placeRes.status, 200);

    const mockRes = await fetch(`${baseUrl}/api/placement/mock-interview/submit`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        learnerId: demoStudent.user.learnerId,
        interviewId: 'mock_loto_field_walkdown',
        responseText:
          'First switch out of auto standby, isolate the motor breaker and apply personal LOTO lock and tag, drain pressure and verify zero energy via try-start before removing guard.',
      }),
    });
    assert.equal(mockRes.status, 200);
    const mockJson = (await mockRes.json()) as {
      scorePercent: number;
      awardedXp: number;
      matchedKeywords: string[];
    };
    assert.ok(mockJson.scorePercent >= 50);
    assert.ok(mockJson.awardedXp > 0);
    assert.ok(mockJson.matchedKeywords.includes('loto'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.writeFileSync(LMS_PROGRESS_FILE, lmsBackup, 'utf-8');
    fs.writeFileSync(ACTIVITY_FILE, activityBackup, 'utf-8');
  }
});

test('Adaptive Multi-Career Scenarios (ML Engineer A & B vs Rotating Equipment C)', () => {
  const lmsBackup = fs.readFileSync(LMS_PROGRESS_FILE, 'utf-8');
  try {
    // Scenario 1 Learner A: Python L3 quiz-assessed, remaining ML skills Not Assessed -> assess_first
    const gapA = analyzeSkillGaps('learner_demo_ml_a');
    assert.ok(gapA);
    assert.equal(gapA!.careerGoalId, 'career_ml_engineer');
    assert.ok(gapA!.notAssessedCount >= 5);
    assert.equal(gapA!.nextRecommendedStep.actionType, 'assess_first');

    const mlRecs = recommendCourses({ careerGoalId: 'career_ml_engineer', limit: 10 });
    assert.ok(mlRecs.length > 0);
    assert.equal(
      mlRecs.some((r) => r.course.domain === 'Rotating Equipment Maintenance'),
      false,
    );

    // Scenario 1 Learner B: Python L4 + Stats L3 quiz-assessed, Linear Algebra L2 -> skips Python, topological ML DAG
    const roadmapB = generateLearningPath('learner_demo_ml_b');
    assert.ok(roadmapB);
    assert.equal(roadmapB!.isValidTopologicalOrder, true);
    assert.ok(roadmapB!.acquiredSkipped.some((s) => s.skillId === 'ml_python'));
    assert.equal(
      roadmapB!.stages.some((s) => s.skillId === 'ml_python'),
      false,
    );

    const idxB = new Map(roadmapB!.stages.map((s) => [s.skillId, s.stageNumber]));
    if (idxB.has('ml_linear_algebra') && idxB.has('ml_fundamentals')) {
      assert.ok(idxB.get('ml_linear_algebra')! < idxB.get('ml_fundamentals')!);
    }
    if (idxB.has('ml_math_calculus') && idxB.has('ml_fundamentals')) {
      assert.ok(idxB.get('ml_math_calculus')! < idxB.get('ml_fundamentals')!);
    }
    if (idxB.has('ml_fundamentals') && idxB.has('ml_deep_learning')) {
      assert.ok(idxB.get('ml_fundamentals')! < idxB.get('ml_deep_learning')!);
    }
    if (idxB.has('ml_fundamentals') && idxB.has('ml_mlops_deploy')) {
      assert.ok(idxB.get('ml_fundamentals')! < idxB.get('ml_mlops_deploy')!);
    }

    const lmsB = getLmsWorkspace('learner_demo_ml_b');
    assert.ok(
      lmsB.activeCourse?.id === 'crs_ml_python_data' ||
        lmsB.activeCourse?.id === 'crs_ml_engineering_core',
    );
    assert.ok(lmsB.dailyChallenge.skillId.startsWith('ml_'));

    // Scenario 2 Learner C: Rotating Equip ID quiz-assessed + LOTO weak + Troubleshooting unassessed
    const gapC = analyzeSkillGaps('learner_demo_rot_c');
    assert.ok(gapC);
    assert.equal(gapC!.careerGoalId, 'career_rotating_maint_tech');
    assert.equal(gapC!.nextRecommendedStep.actionType, 'learn_prerequisite');
    assert.ok(gapC!.nextRecommendedStep.targetSkillIds.includes('rem_safety_loto'));

    const roadmapC = generateLearningPath('learner_demo_rot_c');
    assert.ok(roadmapC);
    assert.equal(roadmapC!.isValidTopologicalOrder, true);
    assert.equal(roadmapC!.stages[0].skillId, 'rem_safety_loto');

    const lmsC = getLmsWorkspace('learner_demo_rot_c');
    assert.ok(lmsC.activeCourse?.id !== lmsB.activeCourse?.id);
    assert.ok(lmsC.dailyChallenge.id !== lmsB.dailyChallenge.id);
    assert.ok(lmsC.dailyChallenge.skillId.startsWith('rem_'));
  } finally {
    fs.writeFileSync(LMS_PROGRESS_FILE, lmsBackup, 'utf-8');
  }
});

test('Multi-type Assessment Rubric Capping, Roadmap Recalculation Diff, and Missing Resource Fallback', () => {
  const learnersBackup = fs.readFileSync(LEARNERS_FILE, 'utf-8');
  const careersBackup = fs.readFileSync(CAREERS_FILE, 'utf-8');
  try {
    const learner = createLearner({
      name: 'Multi-Type ML Learner',
      educationLevel: 'B.Tech CSE',
      interests: ['ML', 'Deep Learning'],
      careerGoalId: 'career_ml_engineer',
      preferredLearningStyle: 'Applied Projects',
      hoursPerWeek: 10,
      targetWeeks: 10,
      skills: [{ skillId: 'ml_python', selfAssessedLevel: 3 }],
    });

    // Submit 1 multi_select (diff 3 -> cap <= 3), 1 true_false (diff 3 -> cap <= 3), 1 short_answer (diff 3 -> cap <= 3)
    const assessmentRes = submitAssessment({
      learnerId: learner.id,
      answers: [
        { questionId: 'q_ml_python_2', selectedIndices: [0, 1, 2] },
        { questionId: 'q_ml_calc_2', selectedIndex: 0 },
        {
          questionId: 'q_ml_fund_2',
          answerText:
            'High bias causes underfitting while high variance causes overfitting; balancing model complexity improves generalization.',
        },
      ],
    });
    assert.ok(assessmentRes);
    assert.equal(assessmentRes!.totalQuestions, 3);
    assert.equal(assessmentRes!.totalCorrect, 3);
    assert.ok(assessmentRes!.readinessAfter >= assessmentRes!.readinessBefore);

    for (const upd of assessmentRes!.skillUpdates) {
      assert.ok(upd.assessedLevel <= 3);
      assert.match(upd.rubricNote, /capped at 3\/5|Quiz rubric/i);
    }

    // Generate initial roadmap, complete stage 0, then recalculate with previousStageIds
    const initialPath = generateLearningPath(learner.id);
    assert.ok(initialPath && initialPath.stages.length >= 3);
    const prevIds = initialPath!.stages.map((s) => s.skillId);
    const completedSkill = prevIds[0];

    updateLearningProgress({
      learnerId: learner.id,
      skillId: completedSkill,
      status: 'Completed',
    });

    const recalcPath = generateLearningPath(learner.id, { previousStageIds: prevIds });
    assert.ok(recalcPath);
    assert.ok(recalcPath!.recalculationDiff);
    assert.equal(recalcPath!.recalculationDiff!.preservedCompletedCount, 1);
    const preservedStage = recalcPath!.stages.find((s) => s.skillId === completedSkill);
    assert.equal(preservedStage?.status, 'Completed');

    // Missing resource fallback for unmapped skill 'iso_technical_writing'
    const unmappedCourses = recommendCourses({ skillId: 'iso_technical_writing' });
    assert.equal(unmappedCourses.length, 0);

    const careers = JSON.parse(careersBackup) as Array<Record<string, unknown>>;
    careers.push({
      id: 'career_tech_writer_test',
      title: 'Technical Reliability Writer',
      domain: 'Rotating Equipment Maintenance',
      description: 'Documents maintenance standards.',
      requiredSkills: [
        { skillId: 'iso_technical_writing', requiredLevel: 3, weight: 1.0, requirementType: 'required' },
      ],
    });
    fs.writeFileSync(CAREERS_FILE, JSON.stringify(careers, null, 2), 'utf-8');

    const unmappedPath = generateLearningPath(learner.id, {
      overrideCareerId: 'career_tech_writer_test',
    });
    assert.ok(unmappedPath);
    const writerStage = unmappedPath!.stages.find((s) => s.skillId === 'iso_technical_writing');
    assert.ok(writerStage);
    assert.equal(writerStage!.recommendedCourses.length, 0);
    assert.equal(writerStage!.resourceNotice, 'No verified resource currently available');
  } finally {
    fs.writeFileSync(LEARNERS_FILE, learnersBackup, 'utf-8');
    fs.writeFileSync(CAREERS_FILE, careersBackup, 'utf-8');
  }
});

test('Admin Skill/Career CRUD RBAC and Live Demo Scenarios Endpoint', async () => {
  const skillsBackup = fs.readFileSync(SKILLS_FILE, 'utf-8');
  const careersBackup = fs.readFileSync(CAREERS_FILE, 'utf-8');
  const activityBackup = fs.readFileSync(ACTIVITY_FILE, 'utf-8');
  const lmsBackup = fs.readFileSync(LMS_PROGRESS_FILE, 'utf-8');

  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const studentToken = loginDemoUser('student')!.token;
    const adminToken = loginDemoUser('admin')!.token;

    // Student gets 403 on admin skill and career endpoints
    const studentSkillRes = await fetch(`${baseUrl}/api/admin/skills`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        name: 'Unauthorized Skill',
        domain: 'AI & Machine Learning',
        category: 'Core',
        description: 'Should fail for student role.',
      }),
    });
    assert.equal(studentSkillRes.status, 403);

    const studentCareerRes = await fetch(`${baseUrl}/api/admin/careers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        title: 'Unauthorized Career',
        domain: 'AI & Machine Learning',
        description: 'Should fail for student role.',
        requiredSkills: [{ skillId: 'ml_python', requiredLevel: 3, weight: 0.8 }],
      }),
    });
    assert.equal(studentCareerRes.status, 403);

    // Admin creates a new skill and career template
    const adminSkillRes = await fetch(`${baseUrl}/api/admin/skills`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        id: 'ml_test_feature_store',
        name: 'Feature Store Engineering',
        domain: 'AI & Machine Learning',
        category: 'MLOps',
        description: 'Manages offline and online ML feature registries for training/serving parity.',
        aliases: ['feature store', 'feast'],
        relatedOccupations: ['Machine Learning Engineer'],
      }),
    });
    assert.equal(adminSkillRes.status, 201);

    const adminCareerRes = await fetch(`${baseUrl}/api/admin/careers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        id: 'career_mlops_test',
        title: 'MLOps Platform Engineer',
        domain: 'AI & Machine Learning',
        description: 'Builds feature stores and deployment pipelines.',
        requiredSkills: [
          { skillId: 'ml_python', requiredLevel: 4, weight: 1.0, requirementType: 'required' },
          {
            skillId: 'ml_test_feature_store',
            requiredLevel: 3,
            weight: 0.9,
            requirementType: 'required',
          },
        ],
      }),
    });
    assert.equal(adminCareerRes.status, 201);

    // Demo scenarios comparator returns distinct live backend runs
    const scenariosRes = await fetch(`${baseUrl}/api/demo/scenarios`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(scenariosRes.status, 200);
    const scenariosJson = (await scenariosRes.json()) as {
      scenarios: Array<{
        learner: { id: string; careerGoalId: string };
        gaps: { nextRecommendedStep: { actionType: string } };
      }>;
    };
    assert.ok(scenariosJson.scenarios.length >= 3);
    const mlA = scenariosJson.scenarios.find((s) => s.learner.id === 'learner_demo_ml_a');
    const rotC = scenariosJson.scenarios.find((s) => s.learner.id === 'learner_demo_rot_c');
    assert.ok(mlA && rotC);
    assert.equal(mlA!.gaps.nextRecommendedStep.actionType, 'assess_first');
    assert.equal(rotC!.gaps.nextRecommendedStep.actionType, 'learn_prerequisite');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.writeFileSync(SKILLS_FILE, skillsBackup, 'utf-8');
    fs.writeFileSync(CAREERS_FILE, careersBackup, 'utf-8');
    fs.writeFileSync(ACTIVITY_FILE, activityBackup, 'utf-8');
    fs.writeFileSync(LMS_PROGRESS_FILE, lmsBackup, 'utf-8');
  }
});

test('Student Portal Navigation & Features: Bookmarks, Weekly Goals, Study Logs, Profile Gate, Assessment History & Explainable Recommendations', async () => {
  const learnersBackup = fs.readFileSync(LEARNERS_FILE, 'utf-8');
  const activityBackup = fs.readFileSync(ACTIVITY_FILE, 'utf-8');

  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const studentDemo = loginDemoUser('student')!;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentDemo.token}`,
    };

    // Incomplete learner profile cannot generate learning path when requireCompleteProfile=true
    const incomplete = createLearner({
      name: 'Incomplete Student',
      educationLevel: 'Not specified',
      department: '',
      interests: [],
      careerGoalId: 'career_ml_engineer',
      preferredLearningStyle: 'Reading',
      hoursPerWeek: 6,
      targetWeeks: 8,
      skills: [],
    });
    const gatedRes = await fetch(`${baseUrl}/api/learning-path/generate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ learnerId: incomplete.id, requireCompleteProfile: true }),
    });
    assert.equal(gatedRes.status, 400);
    const gatedJson = (await gatedRes.json()) as { missingFields: string[] };
    assert.ok(gatedJson.missingFields.includes('department'));
    assert.ok(gatedJson.missingFields.includes('existing skills'));

    // Bookmark toggle persists add and remove
    const coursesRes = await fetch(`${baseUrl}/api/recommendations?limit=1`);
    const coursesJson = (await coursesRes.json()) as {
      recommendations: Array<{ course: { id: string } }>;
    };
    const courseId = coursesJson.recommendations[0].course.id;

    const addBm = await fetch(
      `${baseUrl}/api/learners/${studentDemo.user.learnerId}/bookmarks/toggle`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ courseId }),
      },
    );
    assert.equal(addBm.status, 200);
    const addBmJson = (await addBm.json()) as { bookmarked: boolean; bookmarkedCourseIds: string[] };
    assert.equal(addBmJson.bookmarked, true);
    assert.ok(addBmJson.bookmarkedCourseIds.includes(courseId));

    const removeBm = await fetch(
      `${baseUrl}/api/learners/${studentDemo.user.learnerId}/bookmarks/toggle`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ courseId }),
      },
    );
    assert.equal(removeBm.status, 200);
    const removeBmJson = (await removeBm.json()) as { bookmarked: boolean };
    assert.equal(removeBmJson.bookmarked, false);

    // Weekly goals & study logs update honestly
    const goalRes = await fetch(`${baseUrl}/api/learners/${studentDemo.user.learnerId}/goals`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ skillsPerWeek: 3, hoursPerWeek: 10 }),
    });
    assert.equal(goalRes.status, 200);
    const goalJson = (await goalRes.json()) as {
      learner: { weeklyGoal: { skillsPerWeek: number; hoursPerWeek: number } };
    };
    assert.equal(goalJson.learner.weeklyGoal.skillsPerWeek, 3);
    assert.equal(goalJson.learner.weeklyGoal.hoursPerWeek, 10);

    const logRes = await fetch(`${baseUrl}/api/learners/${studentDemo.user.learnerId}/study-logs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ hours: 2.5, note: 'Reviewed pump cavitation' }),
    });
    assert.equal(logRes.status, 201);
    const logJson = (await logRes.json()) as {
      learner: { weeklyStudyLogs: Array<{ hours: number }> };
    };
    assert.equal(logJson.learner.weeklyStudyLogs[0].hours, 2.5);

    // Multiple assessments preserve all previous records with skillScores
    const qs = getQuestionsForCareerOrSkill({ skillId: 'rem_equip_id' });
    const firstAtt = submitAssessment({
      learnerId: studentDemo.user.learnerId,
      answers: qs.map((q) => ({ questionId: q.id, selectedIndex: 0 })),
    });
    const secondAtt = submitAssessment({
      learnerId: studentDemo.user.learnerId,
      answers: qs.map((q) => ({ questionId: q.id, selectedIndex: 1 })),
    });
    assert.ok(firstAtt && secondAtt);
    assert.equal(secondAtt!.learner.assessmentHistory!.length, 2);
    assert.ok(secondAtt!.learner.assessmentHistory![0].skillScores!.length >= 1);

    // Explainable recommendations and algorithmSummary populated
    const path = generateLearningPath(studentDemo.user.learnerId);
    assert.ok(path && path.algorithmSummary);
    assert.equal(path!.algorithmSummary!.isValidDag, true);
    assert.ok(path!.stages.length > 0);
    assert.ok(path!.stages[0].whySelected && path!.stages[0].whySelected.length > 10);

    // Completing a skill records a real completedSkillDates timestamp
    const targetSkillId = path!.stages[0].skillId;
    const progRes = await fetch(`${baseUrl}/api/progress`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        learnerId: studentDemo.user.learnerId,
        skillId: targetSkillId,
        status: 'Completed',
      }),
    });
    assert.equal(progRes.status, 200);
    const progJson = (await progRes.json()) as {
      learner: { completedSkillDates: Record<string, string> };
    };
    assert.ok(Boolean(progJson.learner.completedSkillDates[targetSkillId]));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.writeFileSync(LEARNERS_FILE, learnersBackup, 'utf-8');
    fs.writeFileSync(ACTIVITY_FILE, activityBackup, 'utf-8');
  }
});

test('Admin Control Centre: RBAC, no passwordHash leakage, org isolation, suspended login rejection, CSV formula escaping, and full assessment evaluation workflow', async () => {
  const dataFiles = [
    'users.json',
    'learners.json',
    'activity.json',
    'admin_assessments.json',
    'assessment_assignments.json',
    'assessment_submissions.json',
    'interventions.json',
    'notifications.json',
    'organisations.json',
    'audit_logs.json',
  ];
  const backups = new Map<string, string | null>();
  for (const name of dataFiles) {
    const filePath = path.resolve(process.cwd(), 'server/data', name);
    backups.set(filePath, fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf-8') : null);
  }

  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const adminToken = loginDemoUser('admin')!.token;
    const studentDemo = loginDemoUser('student')!;
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    };
    const studentHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentDemo.token}`,
    };

    // 1. Unauthenticated & student blocked on admin endpoints
    assert.equal((await fetch(`${baseUrl}/api/admin/overview`)).status, 401);
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/overview`, { headers: studentHeaders })).status,
      403,
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/assessments`, { headers: studentHeaders })).status,
      403,
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/reports/users`, { headers: studentHeaders })).status,
      403,
    );

    // 2. Admin overview & User 360 return real data without exposing passwordHash
    const overviewRes = await fetch(`${baseUrl}/api/admin/overview?range=30d`, {
      headers: adminHeaders,
    });
    assert.equal(overviewRes.status, 200);
    const overviewJson = (await overviewRes.json()) as { kpis: { totalRegisteredUsers: number } };
    assert.ok(overviewJson.kpis.totalRegisteredUsers >= 3);

    const usersListRes = await fetch(`${baseUrl}/api/admin/users`, { headers: adminHeaders });
    assert.equal(usersListRes.status, 200);
    const usersListText = await usersListRes.text();
    assert.equal(usersListText.includes('passwordHash'), false);

    const user360Res = await fetch(`${baseUrl}/api/admin/users/${studentDemo.user.id}`, {
      headers: adminHeaders,
    });
    assert.equal(user360Res.status, 200);
    const user360Text = await user360Res.text();
    assert.equal(user360Text.includes('passwordHash'), false);

    // 3. Register a fresh learner for full workflow + suspension test + CSV escaping test
    const reg = registerUser({
      email: 'workflow.student@college.ac.in',
      password: 'StrongPassword_123!',
      displayName: '=SUM(1,2) Workflow Student',
      educationLevel: 'Undergraduate',
      department: 'Mechanical Engineering',
      interests: ['Maintenance'],
      careerGoalId: 'career_ml_engineer',
      role: 'student',
    });
    assert.ok(reg.user && reg.token && reg.learner);
    const learnerUserId = reg.user!.id;
    const learnerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${reg.token}`,
    };

    // Baseline self-assessment attempt to verify immutable history is preserved
    const qs = getQuestionsForCareerOrSkill({ skillId: 'ml_python' });
    submitAssessment({
      learnerId: reg.learner!.id,
      answers: qs.slice(0, 1).map((q) => ({ questionId: q.id, selectedIndex: 0 })),
    });
    const learnerBeforeRes = await fetch(`${baseUrl}/api/learners`, { headers: learnerHeaders });
    const learnerBeforeJson = (await learnerBeforeRes.json()) as {
      learners: Array<{ id: string; assessmentHistory?: Array<unknown> }>;
    };
    const historyCountBefore =
      learnerBeforeJson.learners.find((l) => l.id === reg.learner!.id)?.assessmentHistory?.length ||
      0;

    // 4. Org isolation: org_admin in org_alpha cannot view user in org_beta / unassigned
    const orgAlphaRes = await fetch(`${baseUrl}/api/admin/organisations`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        name: 'Alpha Dept',
        domain: 'alpha.ac.in',
        description: 'Isolated org for RBAC test',
      }),
    });
    assert.equal(orgAlphaRes.status, 201);
    const orgAlphaId = ((await orgAlphaRes.json()) as { organisation: { id: string } }).organisation
      .id;

    const orgAdminReg = registerUser({
      email: 'orgadmin@alpha.ac.in',
      password: 'StrongPassword_123!',
      displayName: 'Alpha Org Admin',
      role: 'student',
    });
    assert.ok(orgAdminReg.user && orgAdminReg.token);
    await fetch(`${baseUrl}/api/admin/users/${orgAdminReg.user!.id}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ role: 'org_admin', organisationId: orgAlphaId }),
    });
    const orgAdminLogin = loginUser({ email: 'orgadmin@alpha.ac.in', password: 'StrongPassword_123!' });
    assert.ok(orgAdminLogin?.token);
    const isolatedRes = await fetch(`${baseUrl}/api/admin/users/${learnerUserId}`, {
      headers: { Authorization: `Bearer ${orgAdminLogin!.token}` },
    });
    assert.equal(isolatedRes.status, 403);

    // 5. Admin creates Statistics reassessment with MCQ + scenario (manual review)
    const createAssessRes = await fetch(`${baseUrl}/api/admin/assessments`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Statistics Reassessment',
        description: 'Checks statistical reasoning with a scenario question.',
        skillIds: ['ml_stats_prob'],
        careerGoalId: 'career_ml_engineer',
        difficulty: 'Intermediate',
        passingScore: 60,
        timeLimitMinutes: 30,
        maxAttempts: 2,
        instructions: 'Answer both questions clearly.',
        status: 'Active',
        isReassessment: true,
        questions: [
          {
            id: 'q_stat_mcq',
            format: 'mcq',
            prompt: 'Which measure is most sensitive to extreme outliers?',
            skillId: 'ml_stats_prob',
            difficulty: 3,
            marks: 5,
            options: ['Median', 'Mean', 'Mode', 'IQR'],
            correctIndex: 1,
          },
          {
            id: 'q_stat_scen',
            format: 'scenario',
            prompt: 'Explain how you would validate an A/B test with skewed revenue data.',
            skillId: 'ml_stats_prob',
            difficulty: 3,
            marks: 5,
            rubricGuide: 'Mention bootstrapping/non-parametric test and outlier checks.',
          },
        ],
      }),
    });
    assert.equal(createAssessRes.status, 201);
    const createdAssessmentId = (
      (await createAssessRes.json()) as { assessment: { id: string } }
    ).assessment.id;

    // 6. Assign reassessment to learner & verify learner receives in-app notification
    const assignRes = await fetch(
      `${baseUrl}/api/admin/assessments/${createdAssessmentId}/assign`,
      {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          targetMode: 'individual',
          userIds: [learnerUserId],
          priority: 'High',
          notifyImmediately: true,
        }),
      },
    );
    assert.equal(assignRes.status, 201);
    const assignmentId = (
      (await assignRes.json()) as { assignments: Array<{ id: string }> }
    ).assignments[0].id;

    const notifRes = await fetch(`${baseUrl}/api/me/notifications`, { headers: learnerHeaders });
    assert.equal(notifRes.status, 200);
    const notifJson = (await notifRes.json()) as {
      unreadCount: number;
      notifications: Array<{ type: string; title: string }>;
    };
    assert.ok(notifJson.unreadCount >= 1);
    assert.ok(notifJson.notifications.some((n) => n.type === 'assessment_assigned'));

    // 7. Learner starts & submits -> status should be Under Review (manual review required)
    const startRes = await fetch(
      `${baseUrl}/api/me/assigned-assessments/${assignmentId}/start`,
      { method: 'POST', headers: learnerHeaders },
    );
    assert.equal(startRes.status, 200);

    const submitRes = await fetch(
      `${baseUrl}/api/me/assigned-assessments/${assignmentId}/submit`,
      {
        method: 'POST',
        headers: learnerHeaders,
        body: JSON.stringify({
          answers: [
            { questionId: 'q_stat_mcq', selectedIndex: 1 },
            {
              questionId: 'q_stat_scen',
              answerText: 'I would inspect outliers and run a Mann-Whitney U test or bootstrap CI.',
            },
          ],
        }),
      },
    );
    assert.equal(submitRes.status, 201);
    const submitJson = (await submitRes.json()) as {
      submission: { id: string; status: string; requiresManualReview: boolean };
    };
    assert.equal(submitJson.submission.requiresManualReview, true);
    assert.equal(submitJson.submission.status, 'Under Review');

    // 8. Admin manually evaluates scenario question -> updates skill evidence, appends history, preserves old attempt
    const evalRes = await fetch(
      `${baseUrl}/api/admin/submissions/${submitJson.submission.id}/evaluate`,
      {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          questionScores: [
            { questionId: 'q_stat_mcq', awardedMarks: 5 },
            {
              questionId: 'q_stat_scen',
              awardedMarks: 4,
              reviewerComment: 'Good choice of non-parametric test and outlier checks.',
            },
          ],
          feedback: 'Strong statistical reasoning demonstrated.',
        }),
      },
    );
    assert.equal(evalRes.status, 200);
    const evalJson = (await evalRes.json()) as {
      submission: {
        status: string;
        scorePercent: number;
        passed: boolean;
        skillImpact?: Array<{ skillId: string; newEffectiveLevel: number }>;
      };
    };
    assert.equal(evalJson.submission.status, 'Passed');
    assert.equal(evalJson.submission.scorePercent, 90);
    assert.ok(evalJson.submission.skillImpact && evalJson.submission.skillImpact.length >= 1);

    const learnerAfterRes = await fetch(`${baseUrl}/api/learners`, { headers: learnerHeaders });
    const learnerAfterJson = (await learnerAfterRes.json()) as {
      learners: Array<{ id: string; assessmentHistory?: Array<{ source?: string; feedback?: string }> }>;
    };
    const updatedLearner = learnerAfterJson.learners.find((l) => l.id === reg.learner!.id)!;
    assert.equal(updatedLearner.assessmentHistory?.length, historyCountBefore + 1);
    assert.equal(updatedLearner.assessmentHistory?.[0].feedback, 'Strong statistical reasoning demonstrated.');

    // 9. Audit trail recorded admin actions
    const auditRes = await fetch(`${baseUrl}/api/admin/audit-logs`, { headers: adminHeaders });
    assert.equal(auditRes.status, 200);
    const auditJson = (await auditRes.json()) as { auditLogs: Array<{ action: string }> };
    assert.ok(auditJson.auditLogs.length >= 3);

    // 10. CSV report neutralizes formula injection
    const csvRes = await fetch(`${baseUrl}/api/admin/reports/users?format=csv`, {
      headers: adminHeaders,
    });
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get('content-type') || '', /text\/csv/i);
    const csvText = await csvRes.text();
    assert.equal(csvText.includes("'=SUM(1,2) Workflow Student"), true);

    // 11. Suspended user cannot authenticate or call protected routes
    const suspendRes = await fetch(`${baseUrl}/api/admin/users/${learnerUserId}/status`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'suspended', reason: 'Policy review' }),
    });
    assert.equal(suspendRes.status, 200);

    const suspendedApiRes = await fetch(`${baseUrl}/api/me/notifications`, {
      headers: learnerHeaders,
    });
    assert.equal(suspendedApiRes.status, 403);

    const suspendedLogin = loginUser({
      email: 'workflow.student@college.ac.in',
      password: 'StrongPassword_123!',
    });
    assert.ok(suspendedLogin.error);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    for (const [filePath, content] of backups.entries()) {
      if (content === null) {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } else {
        fs.writeFileSync(filePath, content, 'utf-8');
      }
    }
  }
});

function extractCookies(res: Response): { header: string; map: Record<string, string>; raw: string[] } {
  const raw = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')!] : []);
  const map: Record<string, string> = {};
  for (const line of raw) {
    const firstPart = line.split(';')[0];
    const eq = firstPart.indexOf('=');
    if (eq > 0) {
      map[firstPart.slice(0, eq).trim()] = decodeURIComponent(firstPart.slice(eq + 1).trim());
    }
  }
  const header = Object.entries(map)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('; ');
  return { header, map, raw };
}

test('Part B Security: Super Admin bootstrap, strong passwords, lockout, TOTP MFA, recovery codes, HttpOnly cookie CSRF, step-up, and session revocation', async () => {
  const dataDir = path.resolve(process.cwd(), 'server/data');
  const filesToBackup = [
    'users.json',
    'learners.json',
    'sessions.json',
    'security_events.json',
    'system_security.json',
    'audit_logs.json',
    'notifications.json',
  ].map((name) => path.join(dataDir, name));

  const backups = new Map<string, string | null>();
  for (const f of filesToBackup) {
    backups.set(f, fs.existsSync(f) ? fs.readFileSync(f, 'utf-8') : null);
  }
  const prevSecret = process.env.ADMIN_BOOTSTRAP_SECRET;
  const bootstrapSecret = 'TestBootstrapSecret_2026_Secure!';
  process.env.ADMIN_BOOTSTRAP_SECRET = bootstrapSecret;
  resetRateLimitsForTests();

  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Clean out any pre-existing non-demo super_admin for deterministic bootstrap testing
    const usersPath = path.join(dataDir, 'users.json');
    const currentUsers = JSON.parse(fs.readFileSync(usersPath, 'utf-8')) as Array<{ role: string; isDemo?: boolean }>;
    fs.writeFileSync(
      usersPath,
      JSON.stringify(currentUsers.filter((u) => !((u.role === 'super_admin' || u.role === 'admin') && !u.isDemo)), null, 2),
    );

    const statusBefore = await fetch(`${baseUrl}/api/admin/auth/status`);
    assert.equal(statusBefore.status, 200);
    const statusJson = (await statusBefore.json()) as { needsSetup: boolean; setupSecretConfigured: boolean };
    assert.equal(statusJson.needsSetup, true);
    assert.equal(statusJson.setupSecretConfigured, true);

    // 2. Reject bad bootstrap secret
    const badSecretRes = await fetch(`${baseUrl}/api/admin/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bootstrapSecret: 'WrongSecret_123456!',
        email: 'root.security@college.ac.in',
        displayName: 'Root Security Admin',
        password: 'RootAdmin_Strong#2026!',
      }),
    });
    assert.equal(badSecretRes.status, 403);

    // 3. Reject weak password
    const weakPwRes = await fetch(`${baseUrl}/api/admin/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bootstrapSecret,
        email: 'root.security@college.ac.in',
        displayName: 'Root Security Admin',
        password: 'short',
      }),
    });
    assert.equal(weakPwRes.status, 400);

    // 4. Succeed with valid bootstrap secret & strong password
    const setupRes = await fetch(`${baseUrl}/api/admin/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bootstrapSecret,
        email: 'root.security@college.ac.in',
        displayName: 'Root Security Admin',
        password: 'RootAdmin_Strong#2026!',
      }),
    });
    assert.equal(setupRes.status, 201);
    const setupJson = (await setupRes.json()) as { user: { id: string; mustChangePassword?: boolean } };
    assert.equal(setupJson.user.mustChangePassword, true);

    // 5. Repeat bootstrap permanently disabled
    const repeatSetupRes = await fetch(`${baseUrl}/api/admin/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bootstrapSecret,
        email: 'attacker@college.ac.in',
        displayName: 'Attacker',
        password: 'RootAdmin_Strong#2026!',
      }),
    });
    assert.equal(repeatSetupRes.status, 403);

    // 6. First login sets HttpOnly cookie & CSRF cookie and reports mustChangePassword
    const firstLoginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'root.security@college.ac.in',
        password: 'RootAdmin_Strong#2026!',
      }),
    });
    assert.equal(firstLoginRes.status, 200);
    const firstLoginJson = (await firstLoginRes.json()) as { mustChangePassword: boolean; csrfToken: string };
    assert.equal(firstLoginJson.mustChangePassword, true);
    const cookies = extractCookies(firstLoginRes);
    assert.ok(cookies.map.sp_admin_session, 'Expected sp_admin_session cookie');
    assert.ok(cookies.map.sp_csrf, 'Expected sp_csrf cookie');
    const adminCookieLine = cookies.raw.find((c) => c.startsWith('sp_admin_session=')) || '';
    assert.match(adminCookieLine, /HttpOnly/i);

    // 7. CSRF enforcement on mutating cookie-authenticated request
    const noCsrfRes = await fetch(`${baseUrl}/api/admin/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookies.header },
      body: JSON.stringify({
        currentPassword: 'RootAdmin_Strong#2026!',
        newPassword: 'RootAdmin_Rotated#2027!',
      }),
    });
    assert.equal(noCsrfRes.status, 403);

    const changePwRes = await fetch(`${baseUrl}/api/admin/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookies.header,
        'X-CSRF-Token': cookies.map.sp_csrf,
      },
      body: JSON.stringify({
        currentPassword: 'RootAdmin_Strong#2026!',
        newPassword: 'RootAdmin_Rotated#2027!',
      }),
    });
    assert.equal(changePwRes.status, 200);

    // 8. Enroll TOTP MFA and verify 8 recovery codes issued
    const mfaStartRes = await fetch(`${baseUrl}/api/admin/security/mfa/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookies.header,
        'X-CSRF-Token': cookies.map.sp_csrf,
      },
    });
    assert.equal(mfaStartRes.status, 200);
    const { secret } = (await mfaStartRes.json()) as { secret: string };
    assert.ok(secret);

    const totpCode = generateTotpCode(secret);
    const mfaConfirmRes = await fetch(`${baseUrl}/api/admin/security/mfa/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookies.header,
        'X-CSRF-Token': cookies.map.sp_csrf,
      },
      body: JSON.stringify({ code: totpCode }),
    });
    assert.equal(mfaConfirmRes.status, 200);
    const { recoveryCodes } = (await mfaConfirmRes.json()) as { recoveryCodes: string[] };
    assert.equal(recoveryCodes.length, 8);

    // 9. Password login now triggers MFA challenge; TOTP succeeds; backup recovery code works once
    const challengeRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'root.security@college.ac.in',
        password: 'RootAdmin_Rotated#2027!',
      }),
    });
    assert.equal(challengeRes.status, 200);
    const challengeJson = (await challengeRes.json()) as { mfaRequired: boolean; mfaChallengeToken: string };
    assert.equal(challengeJson.mfaRequired, true);

    const mfaVerifyRes = await fetch(`${baseUrl}/api/admin/auth/mfa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: challengeJson.mfaChallengeToken,
        code: generateTotpCode(secret),
      }),
    });
    assert.equal(mfaVerifyRes.status, 200);
    const mfaCookies = extractCookies(mfaVerifyRes);
    assert.ok(mfaCookies.map.sp_admin_session);

    const challenge2Res = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'root.security@college.ac.in',
        password: 'RootAdmin_Rotated#2027!',
      }),
    });
    const challenge2 = (await challenge2Res.json()) as { mfaChallengeToken: string };
    const recoveryVerifyRes = await fetch(`${baseUrl}/api/admin/auth/mfa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: challenge2.mfaChallengeToken,
        code: recoveryCodes[0],
      }),
    });
    assert.equal(recoveryVerifyRes.status, 200);
    const recoveryJson = (await recoveryVerifyRes.json()) as { usedRecoveryCode: boolean };
    assert.equal(recoveryJson.usedRecoveryCode, true);

    // Reusing the same recovery code must fail
    const challenge3Res = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'root.security@college.ac.in',
        password: 'RootAdmin_Rotated#2027!',
      }),
    });
    const challenge3 = (await challenge3Res.json()) as { mfaChallengeToken: string };
    const reuseRes = await fetch(`${baseUrl}/api/admin/auth/mfa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: challenge3.mfaChallengeToken,
        code: recoveryCodes[0],
      }),
    });
    assert.equal(reuseRes.status, 401);

    // 10. Step-up verification required for creating admin & updating security policy
    const authHeaders = {
      'Content-Type': 'application/json',
      Cookie: mfaCookies.header,
      'X-CSRF-Token': mfaCookies.map.sp_csrf,
    };
    const noStepUpRes = await fetch(`${baseUrl}/api/admin/security/policy`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ policy: { maxFailedAttempts: 5 } }),
    });
    assert.equal(noStepUpRes.status, 401);

    const stepUpRes = await fetch(`${baseUrl}/api/admin/security/step-up`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ password: 'RootAdmin_Rotated#2027!', mfaCode: generateTotpCode(secret) }),
    });
    assert.equal(stepUpRes.status, 200);
    const { stepUpToken } = (await stepUpRes.json()) as { stepUpToken: string };
    assert.ok(stepUpToken);

    const updatePolicyRes = await fetch(`${baseUrl}/api/admin/security/policy`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        policy: { maxFailedAttempts: 4, lockoutMinutes: 15 },
        verification: { stepUpToken },
      }),
    });
    assert.equal(updatePolicyRes.status, 200);

    const createAdminRes = await fetch(`${baseUrl}/api/admin/security/admins`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        email: 'sub.admin@college.ac.in',
        displayName: 'Sub Administrator',
        role: 'analyst',
        password: 'SubAdmin_Strong#2026!',
        verification: { stepUpToken },
      }),
    });
    assert.equal(createAdminRes.status, 201);
    const subAdminId = ((await createAdminRes.json()) as { user: { id: string } }).user.id;

    // 11. Cannot suspend own account (400)
    const selfSuspendRes = await fetch(`${baseUrl}/api/admin/security/admins/${setupJson.user.id}/suspend`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ status: 'suspended', verification: { stepUpToken } }),
    });
    assert.equal(selfSuspendRes.status, 400);

    // 12. Repeated failed logins trigger account lockout (423) on sub-admin
    let lastStatus = 0;
    for (let i = 0; i < 4; i++) {
      const failRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'sub.admin@college.ac.in',
          password: 'WrongPassword_999!',
        }),
      });
      lastStatus = failRes.status;
    }
    assert.equal(lastStatus, 423);

    // Last-active Super Admin protection (cannot suspend the sole active non-demo Super Admin)
    const demoAdminLogin = loginDemoUser('admin');
    assert.ok(demoAdminLogin?.token);
    const protectLastRes = await fetch(`${baseUrl}/api/admin/security/admins/${setupJson.user.id}/suspend`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${demoAdminLogin.token}`,
      },
      body: JSON.stringify({ status: 'suspended', verification: {} }),
    });
    assert.equal(protectLastRes.status, 409);
    // Keep subAdminId referenced cleanly
    assert.ok(subAdminId);

    // 13. Session revocation invalidates cookie immediately
    const mySessionsRes = await fetch(`${baseUrl}/api/me/sessions`, { headers: { Cookie: mfaCookies.header } });
    assert.equal(mySessionsRes.status, 200);
    const mySessionsJson = (await mySessionsRes.json()) as { sessions: Array<{ id: string; isCurrent: boolean }> };
    const currentSession = mySessionsJson.sessions.find((s) => s.isCurrent);
    assert.ok(currentSession);

    const overviewRes = await fetch(`${baseUrl}/api/admin/security/overview`, { headers: authHeaders });
    assert.equal(overviewRes.status, 200);
    const overviewJson = (await overviewRes.json()) as { activeSessions: Array<{ id: string; userId: string }> };
    assert.ok(overviewJson.activeSessions.some((s) => s.id === currentSession.id));

    const revokeRes = await fetch(`${baseUrl}/api/admin/security/sessions/${currentSession.id}/revoke`, {
      method: 'POST',
      headers: authHeaders,
    });
    assert.equal(revokeRes.status, 200);

    const afterRevokeRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: mfaCookies.header } });
    assert.equal(afterRevokeRes.status, 401);
  } finally {
    resetRateLimitsForTests();
    if (prevSecret === undefined) delete process.env.ADMIN_BOOTSTRAP_SECRET;
    else process.env.ADMIN_BOOTSTRAP_SECRET = prevSecret;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    for (const [filePath, content] of backups.entries()) {
      if (content === null) {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } else {
        fs.writeFileSync(filePath, content, 'utf-8');
      }
    }
  }
});

test('Part A Learner Hub: Home KPIs, certificates, public verify, upload validation, calendar deadlines, private notes, planner, and AI tutor guardrails', async () => {
  const dataDir = path.resolve(process.cwd(), 'server/data');
  const uploadsDir = path.resolve(process.cwd(), 'server/uploads');
  const filesToBackup = [
    'users.json',
    'learners.json',
    'lms_progress.json',
    'sessions.json',
    'security_events.json',
    'calendar_events.json',
    'study_plans.json',
    'learner_notes.json',
    'certificates.json',
    'tutor_history.json',
    'content_reports.json',
    'assignment_uploads.json',
    'notifications.json',
    'audit_logs.json',
    'assessments.json',
    'assessment_assignments.json',
  ].map((name) => path.join(dataDir, name));

  const backups = new Map<string, string | null>();
  for (const f of filesToBackup) {
    backups.set(f, fs.existsSync(f) ? fs.readFileSync(f, 'utf-8') : null);
  }
  const existingUploads = new Set(fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir) : []);
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Register two learners to test strict isolation
    const regA = registerUser({
      email: 'hub.learner.a@college.ac.in',
      displayName: 'Hub Learner A',
      password: 'LearnerPass_123!',
      careerGoalId: 'career_ml_engineer',
    });
    const regB = registerUser({
      email: 'hub.learner.b@college.ac.in',
      displayName: 'Hub Learner B',
      password: 'LearnerPass_123!',
      careerGoalId: 'career_ml_engineer',
    });
    assert.ok(regA.token && regA.learner && regA.user);
    assert.ok(regB.token && regB.learner && regB.user);
    const headersA = { 'Content-Type': 'application/json', Authorization: `Bearer ${regA.token}` };
    const headersB = { 'Content-Type': 'application/json', Authorization: `Bearer ${regB.token}` };

    // 1. Home KPIs return real structure
    const homeRes = await fetch(`${baseUrl}/api/me/home`, { headers: headersA });
    assert.equal(homeRes.status, 200);
    const homeJson = (await homeRes.json()) as { stats: Record<string, number> };
    assert.equal(typeof homeJson.stats.enrolledCourses, 'number');

    // 2. Certificates: rejected when course incomplete, issued when 100% lessons completed, publicly verifiable
    const catalog = getLmsCatalog();
    const targetCourse = catalog.courses[0];
    const courseLessons = targetCourse.modules.flatMap((m) => m.lessons);
    assert.ok(targetCourse && courseLessons.length > 0);

    const incompleteCertRes = await fetch(`${baseUrl}/api/me/certificates/issue`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ courseId: targetCourse.id }),
    });
    assert.equal(incompleteCertRes.status, 400);

    // Mark all lessons of targetCourse complete in lms_progress.json (array of LearnerLmsProgress)
    const lmsProgressPath = path.join(dataDir, 'lms_progress.json');
    const progList = fs.existsSync(lmsProgressPath)
      ? (JSON.parse(fs.readFileSync(lmsProgressPath, 'utf-8')) as Array<{
          learnerId: string;
          enrolledCourseIds?: string[];
          completedLessonIds?: string[];
          [key: string]: unknown;
        }>)
      : [];
    const existingIdx = progList.findIndex((p) => p.learnerId === regA.learner!.id);
    const lessonIds = courseLessons.map((l) => l.id);
    if (existingIdx >= 0) {
      progList[existingIdx] = {
        ...progList[existingIdx],
        enrolledCourseIds: Array.from(new Set([...(progList[existingIdx].enrolledCourseIds || []), targetCourse.id])),
        completedLessonIds: Array.from(new Set([...(progList[existingIdx].completedLessonIds || []), ...lessonIds])),
      };
    } else {
      progList.push({
        learnerId: regA.learner!.id,
        xp: 0,
        streakDays: 0,
        enrolledCourseIds: [targetCourse.id],
        completedLessonIds: lessonIds,
        completedAssignmentIds: [],
        completedAptitudeIds: [],
        completedTechnicalRoundIds: [],
        completedDailyChallengeDates: [],
        mockInterviews: [],
        badges: [],
      });
    }
    fs.writeFileSync(lmsProgressPath, JSON.stringify(progList, null, 2));

    const issueCertRes = await fetch(`${baseUrl}/api/me/certificates/issue`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ courseId: targetCourse.id }),
    });
    assert.equal(issueCertRes.status, 201);
    const certJson = (await issueCertRes.json()) as { certificate: { certificateCode: string } };
    assert.ok(certJson.certificate.certificateCode);

    const verifyValidRes = await fetch(`${baseUrl}/api/certificates/verify/${certJson.certificate.certificateCode}`);
    assert.equal(verifyValidRes.status, 200);
    const verifyValidJson = (await verifyValidRes.json()) as { valid: boolean };
    assert.equal(verifyValidJson.valid, true);

    const verifyMissingRes = await fetch(`${baseUrl}/api/certificates/verify/NO-SUCH-CODE-999`);
    assert.equal(verifyMissingRes.status, 404);

    // 3. Upload validation: reject .exe and >5MB, accept .txt, block other learner download
    const exeRes = await fetch(`${baseUrl}/api/me/uploads`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        assignmentId: 'asg_test_1',
        originalName: 'malware.exe',
        mimeType: 'application/x-msdownload',
        base64Data: Buffer.from('MZfake').toString('base64'),
      }),
    });
    assert.equal(exeRes.status, 400);

    const bigRes = await fetch(`${baseUrl}/api/me/uploads`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        assignmentId: 'asg_test_1',
        originalName: 'huge.txt',
        mimeType: 'text/plain',
        base64Data: Buffer.alloc(5 * 1024 * 1024 + 128, 'a').toString('base64'),
      }),
    });
    assert.equal(bigRes.status, 400);

    const okUploadRes = await fetch(`${baseUrl}/api/me/uploads`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        assignmentId: 'asg_test_1',
        originalName: 'submission.txt',
        mimeType: 'text/plain',
        base64Data: Buffer.from('My verified assignment solution.').toString('base64'),
      }),
    });
    assert.equal(okUploadRes.status, 201);
    const uploadId = ((await okUploadRes.json()) as { upload: { id: string } }).upload.id;

    const ownerDl = await fetch(`${baseUrl}/api/uploads/${uploadId}`, { headers: headersA });
    assert.equal(ownerDl.status, 200);
    const otherDl = await fetch(`${baseUrl}/api/uploads/${uploadId}`, { headers: headersB });
    assert.equal(otherDl.status, 403);

    const otherDel = await fetch(`${baseUrl}/api/me/uploads/${uploadId}`, {
      method: 'DELETE',
      headers: headersB,
    });
    assert.equal(otherDel.status, 403);

    const ownerDel = await fetch(`${baseUrl}/api/me/uploads/${uploadId}`, {
      method: 'DELETE',
      headers: headersA,
    });
    assert.equal(ownerDel.status, 200);
    const afterDelDl = await fetch(`${baseUrl}/api/uploads/${uploadId}`, { headers: headersA });
    assert.equal(afterDelDl.status, 404);

    // Accept safe Windows browser CSV MIME alias
    const csvUploadRes = await fetch(`${baseUrl}/api/me/uploads`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        assignmentId: 'asg_test_1',
        originalName: 'metrics.csv',
        mimeType: 'application/vnd.ms-excel',
        base64Data: Buffer.from('metric,value\nf1,0.92\n').toString('base64'),
      }),
    });
    assert.equal(csvUploadRes.status, 201);

    // 4. Calendar: personal CRUD + official deadline read-only protection
    const calCreateRes = await fetch(`${baseUrl}/api/me/calendar`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        title: 'Linear Algebra Practice',
        type: 'study',
        startDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
        durationMinutes: 60,
      }),
    });
    assert.equal(calCreateRes.status, 201);
    const eventId = ((await calCreateRes.json()) as { event: { id: string } }).event.id;

    const calPatchRes = await fetch(`${baseUrl}/api/me/calendar/${eventId}`, {
      method: 'PATCH',
      headers: headersA,
      body: JSON.stringify({ title: 'Updated Practice Session' }),
    });
    assert.equal(calPatchRes.status, 200);

    const offPatchRes = await fetch(`${baseUrl}/api/me/calendar/off_demo_deadline`, {
      method: 'PATCH',
      headers: headersA,
      body: JSON.stringify({ title: 'Hack Deadline' }),
    });
    assert.equal(offPatchRes.status, 403);

    const offDeleteRes = await fetch(`${baseUrl}/api/me/calendar/off_demo_deadline`, {
      method: 'DELETE',
      headers: headersA,
    });
    assert.equal(offDeleteRes.status, 403);

    const calDeleteRes = await fetch(`${baseUrl}/api/me/calendar/${eventId}`, {
      method: 'DELETE',
      headers: headersA,
    });
    assert.equal(calDeleteRes.status, 200);

    // 5. Private notes strictly isolated per user
    const noteCreateRes = await fetch(`${baseUrl}/api/me/notes`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        title: 'Private Gradient Notes',
        folder: 'ML Math',
        content: 'Chain rule notes only for A.',
      }),
    });
    assert.equal(noteCreateRes.status, 201);
    const noteId = ((await noteCreateRes.json()) as { note: { id: string } }).note.id;

    const notesBRes = await fetch(`${baseUrl}/api/me/notes`, { headers: headersB });
    const notesBJson = (await notesBRes.json()) as { notes: Array<{ id: string }> };
    assert.equal(notesBJson.notes.some((n) => n.id === noteId), false);

    const otherUpdateNoteRes = await fetch(`${baseUrl}/api/me/notes/${noteId}`, {
      method: 'PUT',
      headers: headersB,
      body: JSON.stringify({ title: 'Tampered', content: 'Tampered' }),
    });
    assert.equal(otherUpdateNoteRes.status, 404);

    const otherDeleteNoteRes = await fetch(`${baseUrl}/api/me/notes/${noteId}`, {
      method: 'DELETE',
      headers: headersB,
    });
    assert.equal(otherDeleteNoteRes.status, 404);

    // 6. Adaptive planner generates Mon–Sun schedule and toggles slot
    const planRes = await fetch(`${baseUrl}/api/me/planner`, {
      method: 'PUT',
      headers: headersA,
      body: JSON.stringify({
        weeklyHours: 8,
        preferredDays: ['Monday', 'Wednesday', 'Friday', 'Sunday'],
        preferredTime: 'Evening',
      }),
    });
    assert.equal(planRes.status, 200);
    const planJson = (await planRes.json()) as { plan: { schedule: Array<{ id: string; completed?: boolean }> } };
    assert.ok(planJson.plan.schedule.length > 0);
    const firstSlotId = planJson.plan.schedule[0].id;

    const toggleRes = await fetch(`${baseUrl}/api/me/planner/slots/${firstSlotId}/toggle`, {
      method: 'POST',
      headers: headersA,
    });
    assert.equal(toggleRes.status, 200);
    const toggledPlan = (await toggleRes.json()) as { plan: { schedule: Array<{ id: string; completed?: boolean }> } };
    assert.equal(toggledPlan.plan.schedule.find((s) => s.id === firstSlotId)?.completed, true);

    // 7. AI Tutor returns honest 503 when GEMINI_API_KEY is unset
    const tutorNoKeyRes = await fetch(`${baseUrl}/api/me/tutor/ask`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ question: 'Explain overfitting in plain English.' }),
    });
    assert.equal(tutorNoKeyRes.status, 503);

    // 8. AI Tutor refuses during active In Progress assessment (anti-cheating guardrail)
    const asgPath = path.join(dataDir, 'assessment_assignments.json');
    const currentAssignments = fs.existsSync(asgPath)
      ? (JSON.parse(fs.readFileSync(asgPath, 'utf-8')) as Array<Record<string, unknown>>)
      : [];
    currentAssignments.push({
      id: 'asg_active_guardrail',
      assessmentId: 'assess_test',
      assessmentTitle: 'Timed Skill Check',
      userId: regA.user!.id,
      learnerId: regA.learner!.id,
      status: 'In Progress',
      priority: 'High',
      assignedAt: new Date().toISOString(),
      assignedBy: 'system',
      attemptsUsed: 0,
      maxAttempts: 1,
    });
    fs.writeFileSync(asgPath, JSON.stringify(currentAssignments, null, 2));

    process.env.GEMINI_API_KEY = 'fake-test-key-should-never-be-called';
    const tutorBlockedRes = await fetch(`${baseUrl}/api/me/tutor/ask`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ question: 'Give me the answer to question 1.' }),
    });
    assert.equal(tutorBlockedRes.status, 200);
    const tutorBlockedJson = (await tutorBlockedRes.json()) as { reply?: { text: string; source?: string } };
    assert.match(tutorBlockedJson.reply?.text || '', /assessment in progress.*cannot reveal direct answers/i);
  } finally {
    if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGeminiKey;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    for (const [filePath, content] of backups.entries()) {
      if (content === null) {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } else {
        fs.writeFileSync(filePath, content, 'utf-8');
      }
    }
    if (fs.existsSync(uploadsDir)) {
      for (const file of fs.readdirSync(uploadsDir)) {
        if (!existingUploads.has(file)) {
          fs.unlinkSync(path.join(uploadsDir, file));
        }
      }
    }
  }
});


