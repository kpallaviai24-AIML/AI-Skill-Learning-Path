import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Circle } from 'lucide-react';
import { api } from '../api';
import {
  CAREER_INTERESTS,
  DEPARTMENTS,
  EDUCATION_LEVELS,
  getSuggestedRolesForInterests,
  TARGET_ROLE_SUGGESTIONS,
} from '../constants/profileOptions';
import { PageHeader } from '../components/PageHeader';
import { computeProfileCompletion } from '../utils/navigation';
import type { CareerGoal, LearnerProfile, ProficiencyScaleEntry, Skill } from '../types';
import type { StudentRouteView } from '../utils/navigation';

interface LearnerProfilePageProps {
  learner: LearnerProfile;
  careers: CareerGoal[];
  skills: Skill[];
  proficiencyScale: ProficiencyScaleEntry[];
  onProfileSaved: (updated: LearnerProfile) => Promise<void> | void;
  onNavigateView: (
    view: StudentRouteView,
    params?: Record<string, string | undefined | null>,
  ) => void;
  onBack: () => void;
}

export function LearnerProfilePage({
  learner,
  careers,
  skills,
  proficiencyScale,
  onProfileSaved,
  onNavigateView,
  onBack,
}: LearnerProfilePageProps) {
  const [name, setName] = useState(learner.name);
  const [educationLevel, setEducationLevel] = useState<string>(
    EDUCATION_LEVELS.includes(learner.educationLevel as (typeof EDUCATION_LEVELS)[number])
      ? learner.educationLevel
      : learner.educationLevel && learner.educationLevel !== 'Not specified'
        ? 'Other'
        : 'Undergraduate',
  );
  const isPresetDept = DEPARTMENTS.includes(
    (learner.department || '') as (typeof DEPARTMENTS)[number],
  );
  const [department, setDepartment] = useState<string>(
    isPresetDept
      ? learner.department || 'Computer Science and Engineering'
      : learner.department
        ? 'Other'
        : 'Computer Science and Engineering',
  );
  const [customDepartment, setCustomDepartment] = useState<string>(
    isPresetDept ? '' : learner.department || '',
  );
  const [institution, setInstitution] = useState(learner.institution || '');
  const [interests, setInterests] = useState<string[]>(learner.interests || []);

  const initialRoleMatch = TARGET_ROLE_SUGGESTIONS.find(
    (r) =>
      r.label === learner.customTargetRole ||
      (!learner.customTargetRole && r.careerGoalId === learner.careerGoalId),
  );
  const [selectedRoleLabel, setSelectedRoleLabel] = useState<string>(
    initialRoleMatch
      ? initialRoleMatch.label
      : learner.customTargetRole
        ? 'Other'
        : 'AI/ML Engineer',
  );
  const [customRole, setCustomRole] = useState<string>(
    initialRoleMatch ? '' : learner.customTargetRole || '',
  );
  const [hoursPerWeek, setHoursPerWeek] = useState<number>(learner.hoursPerWeek || 6);

  const hasAnySkillRated = learner.skills.some(
    (s) => s.selfAssessedLevel > 0 || s.assessedLevel !== null,
  );
  // Open skills checklist automatically if the student hasn't added any existing skills yet
  const [showSkills, setShowSkills] = useState(!hasAnySkillRated);
  const [skillRatings, setSkillRatings] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const rec of learner.skills) {
      map[rec.skillId] = rec.selfAssessedLevel;
    }
    return map;
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setName(learner.name);
    setInstitution(learner.institution || '');
    setInterests(learner.interests || []);
    setHoursPerWeek(learner.hoursPerWeek || 6);
    const map: Record<string, number> = {};
    for (const rec of learner.skills) {
      map[rec.skillId] = rec.selfAssessedLevel;
    }
    setSkillRatings(map);
  }, [learner]);

  const roleSuggestions = getSuggestedRolesForInterests(interests);
  const allRoles = [...roleSuggestions.matched, ...roleSuggestions.others];
  const resolvedRole = allRoles.find((r) => r.label === selectedRoleLabel);
  const resolvedCareerId =
    resolvedRole?.careerGoalId || learner.careerGoalId || careers[0]?.id || 'career_ml_engineer';
  const activeCareer = careers.find((c) => c.id === resolvedCareerId) || careers[0];
  const relevantSkillIds = new Set(activeCareer?.requiredSkills.map((r) => r.skillId) || []);
  const relevantSkills = skills.filter((s) => relevantSkillIds.has(s.id));

  const ratedRelevantCount = relevantSkills.filter((s) => (skillRatings[s.id] || 0) > 0).length;
  const completion = computeProfileCompletion(learner);

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item],
    );
  };

  const handleSave = async (e: React.FormEvent, goToTest = false) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);
    const finalDept = department === 'Other' ? customDepartment.trim() : department;
    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!finalDept) {
      setError('Please enter your department.');
      return;
    }
    const finalCustomRole = selectedRoleLabel === 'Other' ? customRole.trim() : selectedRoleLabel;
    if (selectedRoleLabel === 'Other' && !finalCustomRole) {
      setError('Please enter your target career role.');
      return;
    }

    const updatedSkills = relevantSkills
      .filter((s) => (skillRatings[s.id] || 0) > 0)
      .map((s) => ({
        skillId: s.id,
        selfAssessedLevel: skillRatings[s.id],
      }));

    // Keep ratings for skills outside current career too
    for (const rec of learner.skills) {
      if (!relevantSkillIds.has(rec.skillId) && rec.selfAssessedLevel > 0) {
        updatedSkills.push({
          skillId: rec.skillId,
          selfAssessedLevel: rec.selfAssessedLevel,
        });
      }
    }

    setSaving(true);
    try {
      const res = await api.updateLearner(learner.id, {
        name: name.trim(),
        educationLevel,
        department: finalDept,
        institution: institution.trim(),
        interests,
        careerGoalId: resolvedCareerId,
        customTargetRole: finalCustomRole,
        hoursPerWeek: Math.max(1, Math.min(40, Number(hoursPerWeek) || 6)),
        skills: updatedSkills,
      });
      await onProfileSaved(res.learner);
      setSavedNotice(true);
      if (goToTest) {
        onNavigateView('assessment');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => handleSave(e, false)} className="space-y-6">
      <PageHeader
        sectionLabel="Step 1 · My Profile"
        title="My Profile"
        subtitle="Keep your education, department, existing skills, and career goal up to date."
        breadcrumbs={[
          { label: 'Dashboard', onClick: () => onNavigateView('dashboard') },
          { label: 'My Profile' },
        ]}
        onBack={onBack}
      />

      {/* Profile Completion Checklist Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Profile Completion:{' '}
            <span
              className={`font-bold tabular-nums ${
                completion.isComplete
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {completion.percent}%
            </span>
          </p>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Required before generating your learning path
          </span>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {completion.items.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5 text-xs">
              {item.done ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />
              )}
              <span
                className={
                  item.done
                    ? 'text-slate-700 dark:text-slate-200'
                    : 'text-amber-700 dark:text-amber-300 font-medium'
                }
              >
                {item.label}
              </span>
            </span>
          ))}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {savedNotice && (
        <div
          role="status"
          className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-4"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Profile saved successfully.
          </span>
          <button
            type="button"
            onClick={() => onNavigateView('assessment')}
            className="text-sm font-medium text-emerald-900 dark:text-emerald-100 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            Continue to Skill Test
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Basic Details */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
          Personal &amp; Education Details
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="profile-name"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Full Name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Email Address
            </label>
            <input
              id="profile-email"
              type="email"
              disabled
              value={learner.email || 'Demo account'}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-500"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-edu"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Education Level
            </label>
            <select
              id="profile-edu"
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {EDUCATION_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-college"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              College / Institution
            </label>
            <input
              id="profile-college"
              type="text"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="Optional"
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label
              htmlFor="profile-dept"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Department
            </label>
            <select
              id="profile-dept"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
            {department === 'Other' && (
              <input
                type="text"
                required
                value={customDepartment}
                onChange={(e) => setCustomDepartment(e.target.value)}
                placeholder="Enter your department name"
                className="mt-2 w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            )}
          </div>
        </div>
      </section>

      {/* Career Interests & Target Role */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
          Career Interests &amp; Goal
        </h3>

        <div className="space-y-2">
          <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">
            Select your interests
          </span>
          <div className="flex flex-wrap gap-2">
            {CAREER_INTERESTS.map((item) => {
              const active = interests.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleInterest(item)}
                  className={`px-3 py-1.5 text-xs sm:text-sm rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 text-blue-700 dark:text-blue-300 font-medium'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="profile-role"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Target Role
            </label>
            <select
              id="profile-role"
              value={selectedRoleLabel}
              onChange={(e) => setSelectedRoleLabel(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <optgroup label="Suggested for your interests">
                {roleSuggestions.matched.map((r) => (
                  <option key={r.label} value={r.label}>
                    {r.label}
                  </option>
                ))}
              </optgroup>
              {roleSuggestions.others.length > 0 && (
                <optgroup label="More roles">
                  {roleSuggestions.others.map((r) => (
                    <option key={r.label} value={r.label}>
                      {r.label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {selectedRoleLabel === 'Other' && (
              <input
                type="text"
                required
                value={customRole}
                onChange={(e) => setCustomRole(e.target.value)}
                placeholder="Type your target role"
                className="mt-2 w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-hours"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Study Time per Week (hours)
            </label>
            <input
              id="profile-hours"
              type="number"
              min={1}
              max={40}
              value={hoursPerWeek}
              onChange={(e) => setHoursPerWeek(Number(e.target.value))}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
            />
          </div>
        </div>
      </section>

      {/* Existing Skills Checklist */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSkills((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
        >
          <div>
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Existing Skills ({ratedRelevantCount} rated)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Rate at least one skill you know (even as Beginner) for {activeCareer?.title || 'your target role'}.
            </p>
          </div>
          {showSkills ? (
            <ChevronUp className="w-5 h-5 text-slate-400" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-400" />
          )}
        </button>

        {showSkills && (
          <div className="px-6 pb-6 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {relevantSkills.map((skill) => {
              const current = skillRatings[skill.id] || 0;
              return (
                <div
                  key={skill.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {skill.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {skill.category}
                    </p>
                  </div>
                  <select
                    aria-label={`Level for ${skill.name}`}
                    value={current}
                    onChange={(e) =>
                      setSkillRatings((prev) => ({
                        ...prev,
                        [skill.id]: Number(e.target.value),
                      }))
                    }
                    className="sm:w-52 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value={0}>Not sure yet</option>
                    {proficiencyScale.map((scale) => (
                      <option key={scale.level} value={scale.level}>
                        {scale.level} - {scale.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={(e) => handleSave(e, true)}
          className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
        >
          <span>Continue to Skill Test</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </form>
  );
}
