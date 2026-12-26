import React, { useEffect, useMemo, useState } from 'react';
import {
  Shield,
  Plus,
  CheckCircle2,
  AlertCircle,
  Users,
  BookPlus,
  ScrollText,
  Layers,
  Briefcase,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import type {
  ActivityLogEntry,
  AdminUserRow,
  CareerGoal,
  PageId,
  PublicUser,
  RequirementImportance,
  Skill,
  UserRole,
} from '../types';

interface AdminDashboardPageProps {
  currentUser: PublicUser;
  careers?: CareerGoal[];
  onCatalogUpdated?: () => void;
  onNavigate: (page: PageId) => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  currentUser,
  careers: initialCareers = [],
  onCatalogUpdated,
  onNavigate,
}) => {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [careers, setCareers] = useState<CareerGoal[]>(initialCareers);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add/edit skill form
  const [editSkillId, setEditSkillId] = useState('');
  const [skillName, setSkillName] = useState('');
  const [skillDomain, setSkillDomain] = useState('Machine Learning & AI');
  const [skillCategory, setSkillCategory] = useState('Machine Learning');
  const [skillDescription, setSkillDescription] = useState('');
  const [skillAliases, setSkillAliases] = useState('');
  const [savingSkill, setSavingSkill] = useState(false);

  // Add/edit career template form
  const [selectedCareerId, setSelectedCareerId] = useState<string>('');
  const [careerTitle, setCareerTitle] = useState('');
  const [careerDomain, setCareerDomain] = useState('Machine Learning & AI');
  const [careerLevel, setCareerLevel] = useState('Entry to Mid-Level');
  const [careerIndustry, setCareerIndustry] = useState('Software & Applied AI');
  const [careerDescription, setCareerDescription] = useState('');
  const [careerSkillRows, setCareerSkillRows] = useState<
    Array<{
      skillId: string;
      requiredLevel: number;
      weight: number;
      requirementType: RequirementImportance;
    }>
  >([]);
  const [addRowSkillId, setAddRowSkillId] = useState('');
  const [savingCareer, setSavingCareer] = useState(false);

  // Add verified course form
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [domain, setDomain] = useState('Machine Learning & AI');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [durationHours, setDurationHours] = useState(8);
  const [language, setLanguage] = useState('English');
  const [cost, setCost] = useState('Free / Institutional Access');
  const [url, setUrl] = useState('');
  const [tagsText, setTagsText] = useState('python, machine learning, data');
  const [description, setDescription] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [selectedCourseCareers, setSelectedCourseCareers] = useState<string[]>([]);
  const [submittingCourse, setSubmittingCourse] = useState(false);

  const loadAdminData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [uRes, lRes, sRes, cRes] = await Promise.all([
        api.adminListUsers(),
        api.adminGetAuditLogs(),
        api.getSkills(),
        api.getCareers(),
      ]);
      setUsers(uRes.users);
      setLogs(lRes.logs);
      setSkills(sRes.skills);
      setCareers(cRes.careers);
      if (sRes.skills.length > 0 && selectedSkills.length === 0) {
        setSelectedSkills([sRes.skills[0].id]);
        setAddRowSkillId(sRes.skills[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load administrator data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skillMap = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);
  const domainChoices = useMemo(
    () =>
      Array.from(
        new Set([
          ...skills.map((s) => s.domain),
          ...careers.map((c) => c.domain),
          'Rotating Equipment Maintenance',
          'Machine Learning & AI',
          'Data Science & Analytics',
          'Software & Web Engineering',
          'Cloud & Cybersecurity',
        ]),
      ),
    [skills, careers],
  );

  const loadCareerIntoEditor = (careerId: string) => {
    setSelectedCareerId(careerId);
    if (!careerId) {
      setCareerTitle('');
      setCareerDomain('Machine Learning & AI');
      setCareerLevel('Entry to Mid-Level');
      setCareerIndustry('Software & Applied AI');
      setCareerDescription('');
      setCareerSkillRows([]);
      return;
    }
    const found = careers.find((c) => c.id === careerId);
    if (!found) return;
    setCareerTitle(found.title);
    setCareerDomain(found.domain);
    setCareerLevel(found.level || 'Entry to Mid-Level');
    setCareerIndustry(found.industry || '');
    setCareerDescription(found.description);
    setCareerSkillRows(
      found.requiredSkills.map((r) => ({
        skillId: r.skillId,
        requiredLevel: r.requiredLevel,
        weight: r.weight,
        requirementType: r.requirementType || 'required',
      })),
    );
  };

  const handleRoleChange = async (userId: string, nextRole: UserRole) => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.adminUpdateUserRole(userId, nextRole);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: res.user.role } : u)));
      setNotice(`Updated ${res.user.displayName} role to ${nextRole}.`);
      const lRes = await api.adminGetAuditLogs();
      setLogs(lRes.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user role.');
    }
  };

  const handleSaveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingSkill(true);
    try {
      const res = await api.adminSaveSkill({
        id: editSkillId || undefined,
        name: skillName,
        domain: skillDomain,
        category: skillCategory,
        description: skillDescription,
        aliases: skillAliases
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean),
      });
      setNotice(`Saved skill '${res.skill.name}' (${res.skill.id}) to skills.json.`);
      setEditSkillId('');
      setSkillName('');
      setSkillDescription('');
      setSkillAliases('');
      await loadAdminData();
      onCatalogUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save skill.');
    } finally {
      setSavingSkill(false);
    }
  };

  const handleAddCareerSkillRow = () => {
    if (!addRowSkillId) return;
    if (careerSkillRows.some((r) => r.skillId === addRowSkillId)) return;
    setCareerSkillRows((prev) => [
      ...prev,
      { skillId: addRowSkillId, requiredLevel: 3, weight: 0.85, requirementType: 'required' },
    ]);
  };

  const handleSaveCareer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (careerSkillRows.length === 0) {
      setError('Add at least one required skill to the career matrix.');
      return;
    }
    setSavingCareer(true);
    try {
      const res = await api.adminSaveCareer({
        id: selectedCareerId || undefined,
        title: careerTitle,
        domain: careerDomain,
        level: careerLevel,
        industry: careerIndustry,
        description: careerDescription,
        requiredSkills: careerSkillRows,
      });
      setNotice(`Saved career template '${res.career.title}' (${res.career.requiredSkills.length} mapped skills).`);
      await loadAdminData();
      setSelectedCareerId(res.career.id);
      onCatalogUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save career template.');
    } finally {
      setSavingCareer(false);
    }
  };

  const toggleSkill = (skillId: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId],
    );
  };

  const toggleCourseCareer = (careerId: string) => {
    setSelectedCourseCareers((prev) =>
      prev.includes(careerId) ? prev.filter((id) => id !== careerId) : [...prev, careerId],
    );
  };

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmittingCourse(true);
    try {
      const res = await api.adminAddCourse({
        title,
        provider,
        domain,
        careerIds: selectedCourseCareers,
        description,
        skillsCovered: selectedSkills,
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        difficulty,
        durationHours,
        language,
        cost,
        url: url.trim() || null,
      });
      setNotice(`Added '${res.course.title}' to courses.json.`);
      setTitle('');
      setProvider('');
      setDescription('');
      setUrl('');
      const lRes = await api.adminGetAuditLogs();
      setLogs(lRes.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add course resource.');
    } finally {
      setSubmittingCourse(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
            <Shield className="w-3.5 h-3.5" />
            <span>Administrator Governance Console</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Users, Skills, Career Templates &amp; Catalog Admin
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Signed in as{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {currentUser.displayName}
            </span>{' '}
            · Server-enforced Admin RBAC active.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('graph')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            Review Graph Edges
          </button>
          <button
            type="button"
            onClick={() => onNavigate('datasets')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            Inspect Datasets
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg text-xs text-red-900 dark:text-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* User & Role Management */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-slate-700 dark:text-slate-300" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Registered Accounts &amp; Role Assignment ({users.length})
          </h2>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500">Loading accounts…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Name</th>
                  <th className="py-2.5 px-4 font-medium">Email</th>
                  <th className="py-2.5 px-4 font-medium">Account Type</th>
                  <th className="py-2.5 px-4 font-medium">Profile</th>
                  <th className="py-2.5 pl-4 font-medium">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100">
                      {u.displayName}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                      {u.email}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {u.isDemo ? 'Demo Account' : 'Registered User'}
                    </td>
                    <td className="py-3 px-4">
                      {(() => {
                        const complete = Boolean(
                          u.educationLevel &&
                            u.educationLevel !== 'Not specified' &&
                            u.department &&
                            u.skillsCount > 0 &&
                            u.careerGoalId,
                        );
                        return (
                          <span
                            className={
                              complete
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : 'text-amber-700 dark:text-amber-400 font-medium'
                            }
                          >
                            {complete ? 'Completed' : 'Pending setup'}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-3 pl-4">
                      <select
                        aria-label={`Role for ${u.displayName}`}
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      >
                        <option value="student">student</option>
                        <option value="professor">professor</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Knowledge Base Skill Manager */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-slate-700 dark:text-slate-300" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Knowledge Base Skill Manager ({skills.length} Skills)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add a new skill or select an existing skill ID to update its taxonomy metadata and NLP aliases.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveSkill} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Edit Existing (optional)
              </label>
              <select
                value={editSkillId}
                onChange={(e) => {
                  const id = e.target.value;
                  setEditSkillId(id);
                  const found = skillMap.get(id);
                  if (found) {
                    setSkillName(found.name);
                    setSkillDomain(found.domain);
                    setSkillCategory(found.category);
                    setSkillDescription(found.description);
                    setSkillAliases(found.aliases.join(', '));
                  } else {
                    setSkillName('');
                    setSkillDescription('');
                    setSkillAliases('');
                  }
                }}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="">+ Create New Skill</option>
                {skills.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.id})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Skill Name
              </label>
              <input
                type="text"
                required
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                placeholder="e.g., Vector Databases & RAG"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Domain
              </label>
              <input
                type="text"
                required
                list="admin-domain-options"
                value={skillDomain}
                onChange={(e) => setSkillDomain(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <datalist id="admin-domain-options">
                {domainChoices.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <input
                type="text"
                required
                value={skillCategory}
                onChange={(e) => setSkillCategory(e.target.value)}
                placeholder="e.g., Applied AI Systems"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <input
                type="text"
                required
                value={skillDescription}
                onChange={(e) => setSkillDescription(e.target.value)}
                placeholder="Clear definition used for TF-IDF and learner clarity…"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                NLP Extraction Aliases (comma-separated)
              </label>
              <input
                type="text"
                value={skillAliases}
                onChange={(e) => setSkillAliases(e.target.value)}
                placeholder="e.g., retrieval augmented generation, vector search"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSkill}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 dark:bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {savingSkill ? 'Saving Skill…' : editSkillId ? 'Update Skill' : 'Add Skill to Knowledge Base'}
          </button>
        </form>
      </section>

      {/* Career Template & Skill Matrix Editor */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-slate-700 dark:text-slate-300" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Career Template &amp; Skill Matrix Editor ({careers.length} Careers)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create or update career skill targets, required proficiency levels (1–5), weights, and importance tags.
              </p>
            </div>
          </div>
          <select
            aria-label="Select career template to edit"
            value={selectedCareerId}
            onChange={(e) => loadCareerIntoEditor(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="">+ Create New Career Template</option>
            {careers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} ({c.requiredSkills.length} skills)
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleSaveCareer} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Career Title
              </label>
              <input
                type="text"
                required
                value={careerTitle}
                onChange={(e) => setCareerTitle(e.target.value)}
                placeholder="e.g., MLOps Platform Engineer"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Domain
              </label>
              <input
                type="text"
                required
                list="admin-domain-options"
                value={careerDomain}
                onChange={(e) => setCareerDomain(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Level
              </label>
              <input
                type="text"
                value={careerLevel}
                onChange={(e) => setCareerLevel(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Industry
              </label>
              <input
                type="text"
                value={careerIndustry}
                onChange={(e) => setCareerIndustry(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Career Description
            </label>
            <input
              type="text"
              required
              value={careerDescription}
              onChange={(e) => setCareerDescription(e.target.value)}
              placeholder="Role responsibilities and prerequisite expectations…"
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Add Skill Row */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <select
              aria-label="Add skill to career matrix"
              value={addRowSkillId}
              onChange={(e) => setAddRowSkillId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              {skills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.domain})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddCareerSkillRow}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Skill to Matrix
            </button>
          </div>

          {careerSkillRows.length > 0 && (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400">
                    <th className="py-2 px-3 font-medium">Skill</th>
                    <th className="py-2 px-3 font-medium">Required Level (1–5)</th>
                    <th className="py-2 px-3 font-medium">Weight (0.1–1.0)</th>
                    <th className="py-2 px-3 font-medium">Importance</th>
                    <th className="py-2 px-3 font-medium text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {careerSkillRows.map((row, idx) => (
                    <tr key={row.skillId}>
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">
                        {skillMap.get(row.skillId)?.name || row.skillId}
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min={1}
                          max={5}
                          value={row.requiredLevel}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(5, Number(e.target.value) || 3));
                            setCareerSkillRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, requiredLevel: val } : r)),
                            );
                          }}
                          className="w-20 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 font-mono"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          step={0.05}
                          min={0.1}
                          max={1}
                          value={row.weight}
                          onChange={(e) => {
                            const val = Math.max(0.1, Math.min(1, Number(e.target.value) || 0.8));
                            setCareerSkillRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, weight: val } : r)),
                            );
                          }}
                          className="w-20 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 font-mono"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <select
                          value={row.requirementType}
                          onChange={(e) =>
                            setCareerSkillRows((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, requirementType: e.target.value as RequirementImportance }
                                  : r,
                              ),
                            )
                          }
                          className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
                        >
                          <option value="required">required</option>
                          <option value="recommended">recommended</option>
                          <option value="optional">optional</option>
                        </select>
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setCareerSkillRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <button
            type="submit"
            disabled={savingCareer}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {savingCareer
              ? 'Saving Career Template…'
              : selectedCareerId
                ? 'Update Career Template'
                : 'Create Career Template'}
          </button>
        </form>
      </section>

      {/* Add Verified Course Resource */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <BookPlus className="w-4 h-4 text-slate-700 dark:text-slate-300" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Add Verified Learning Resource
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Appends a verified entry to courses.json for Member 3 TF-IDF recommendations. Leave URL empty if offline catalog-only.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddCourse} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Course Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Applied Feature Engineering & Model Validation"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Provider
              </label>
              <input
                type="text"
                required
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                placeholder="e.g., NPTEL / Coursera / Institutional Track"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Domain
              </label>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {domainChoices.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Difficulty
              </label>
              <select
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')
                }
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Duration (hours)
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Language
              </label>
              <input
                type="text"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Cost / Access
              </label>
              <input
                type="text"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Verified Resource URL (optional, http:// or https://)
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Keywords / Tags (comma separated)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize learning outcomes and modules covered…"
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Mapped Career Tracks (optional)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-32 overflow-y-auto">
              {careers.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 p-2 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <input
                    type="checkbox"
                    checked={selectedCourseCareers.includes(c.id)}
                    onChange={() => toggleCourseCareer(c.id)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span className="truncate">{c.title}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Skills Covered ({selectedSkills.length} selected)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-44 overflow-y-auto">
              {skills.map((s) => (
                <label
                  key={s.id}
                  className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 p-2 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <input
                    type="checkbox"
                    checked={selectedSkills.includes(s.id)}
                    onChange={() => toggleSkill(s.id)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span className="truncate">{s.name}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submittingCourse}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {submittingCourse ? 'Saving Course…' : 'Add Resource to Catalog'}
          </button>
        </form>
      </section>

      {/* Audit Logs */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ScrollText className="w-4 h-4 text-slate-700 dark:text-slate-300" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Recent System Audit Logs ({logs.length})
          </h2>
        </div>
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">Timestamp</th>
                <th className="py-2 px-4 font-medium">Actor</th>
                <th className="py-2 px-4 font-medium">Role</th>
                <th className="py-2 px-4 font-medium">Action</th>
                <th className="py-2 pl-4 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.map((entry) => (
                <tr key={entry.id}>
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {new Date(entry.timestamp).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                    {entry.actorName}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400">
                    {entry.role}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-blue-800 dark:text-blue-400">
                    {entry.action}
                  </td>
                  <td className="py-2.5 pl-4 text-slate-600 dark:text-slate-300">{entry.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
