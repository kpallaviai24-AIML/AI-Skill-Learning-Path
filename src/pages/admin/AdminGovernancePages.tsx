import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  Download,
  HeartHandshake,
  Plus,
  Printer,
  Shield,
} from 'lucide-react';
import { api } from '../../api';
import type {
  AdminUserRow,
  AuditLogEntry,
  CareerGoal,
  LearningIntervention,
  Organisation,
  PlatformNotification,
  Skill,
  UserRole,
} from '../../types';

// ---------- Courses, Skills & Career Catalog ----------
export function AdminCoursesPage({
  skills,
  careers,
  onCatalogChanged,
  onNotify,
}: {
  skills: Skill[];
  careers: CareerGoal[];
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [domain, setDomain] = useState('AI & Machine Learning');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [durationHours, setDurationHours] = useState(8);
  const [skillId, setSkillId] = useState(skills[0]?.id || '');

  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('Core');
  const [newSkillDesc, setNewSkillDesc] = useState('');

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.adminAddCourse({
        title,
        provider,
        domain,
        description,
        skillsCovered: skillId ? [skillId] : [],
        tags: [domain.toLowerCase(), difficulty.toLowerCase()],
        difficulty,
        durationHours: Number(durationHours),
        url: url.trim() || null,
      });
      setTitle('');
      setProvider('');
      setDescription('');
      setUrl('');
      onNotify('Course resource added to catalog.');
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add course.');
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.adminSaveSkill({
        name: newSkillName,
        domain,
        category: newSkillCategory,
        description: newSkillDesc,
      });
      setNewSkillName('');
      setNewSkillDesc('');
      onNotify('Skill saved to catalog.');
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save skill.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
          Courses, Skills & Career Catalog
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {skills.length} skills · {careers.length} career tracks currently available to learners.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleAddCourse} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            Add Verified Course Resource
          </h3>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Course title" className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <div className="grid grid-cols-2 gap-3">
            <input required value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="Provider (e.g., NPTEL)" className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <input required value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="Domain" className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>
          <textarea required rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short course description" className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <div className="grid grid-cols-3 gap-2">
            <select value={skillId} onChange={(e) => setSkillId(e.target.value)} className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)} className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
            <input type="number" min={1} value={durationHours} onChange={(e) => setDurationHours(Number(e.target.value))} placeholder="Hours" className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https:// course URL (optional)" className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add Course
          </button>
        </form>

        <form onSubmit={handleAddSkill} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            Add Skill to Knowledge Base
          </h3>
          <input required value={newSkillName} onChange={(e) => setNewSkillName(e.target.value)} placeholder="Skill name" className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <div className="grid grid-cols-2 gap-3">
            <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="Domain" className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <input value={newSkillCategory} onChange={(e) => setNewSkillCategory(e.target.value)} placeholder="Category" className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>
          <textarea required rows={3} value={newSkillDesc} onChange={(e) => setNewSkillDesc(e.target.value)} placeholder="Clear competency description" className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Save Skill
          </button>
        </form>
      </div>
    </div>
  );
}

// ---------- Learning Interventions ----------
export function AdminInterventionsPage({
  skills,
  onNotify,
}: {
  skills: Skill[];
  onNotify: (msg: string) => void;
}) {
  const [items, setItems] = useState<LearningIntervention[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userId, setUserId] = useState('');
  const [reason, setReason] = useState('');
  const [targetNote, setTargetNote] = useState('');
  const [skillId, setSkillId] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  const load = useCallback(async () => {
    const [intRes, usrRes] = await Promise.all([
      api.adminListInterventions(),
      api.adminListUsers({ pageSize: 100 }),
    ]);
    setItems(intRes.interventions);
    setUsers(usrRes.users);
    if (!userId && usrRes.users[0]) setUserId(usrRes.users[0].id);
  }, [userId]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.adminCreateIntervention({
        userId,
        reason,
        targetNote,
        prerequisiteSkillIds: skillId ? [skillId] : [],
        followUpDate: followUpDate || undefined,
      });
      setReason('');
      setTargetNote('');
      setFollowUpDate('');
      onNotify('Intervention created and learner notified.');
      load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create intervention.');
    }
  };

  const handleStatus = async (id: string, status: LearningIntervention['status']) => {
    try {
      await api.adminUpdateInterventionStatus(id, status);
      onNotify(`Intervention marked ${status}.`);
      load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
          Learning Interventions & Support Plans
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Assign targeted guidance, prerequisite revisions, and follow-up dates for learners.
        </p>
      </div>

      <form onSubmit={handleCreate} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
        <select value={userId} onChange={(e) => setUserId(e.target.value)} className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
          {users.map((u) => <option key={u.id} value={u.id}>{u.displayName} ({u.email})</option>)}
        </select>
        <select value={skillId} onChange={(e) => setSkillId(e.target.value)} className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
          <option value="">Prerequisite focus skill (optional)</option>
          {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for support plan" className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <textarea rows={2} value={targetNote} onChange={(e) => setTargetNote(e.target.value)} placeholder="Actionable learning notes" className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <div>
          <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer">
            <HeartHandshake className="w-4 h-4" /> Create Support Plan
          </button>
        </div>
      </form>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {items.length === 0 ? (
          <p className="text-sm text-slate-500 p-8 text-center">No active learning interventions.</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  {item.learnerName} — {item.reason}
                </p>
                <p className="text-xs text-slate-500">
                  {item.targetNote || 'No extra notes'} · Follow-up: {item.followUpDate || 'Flexible'} · By {item.createdByName}
                </p>
              </div>
              <select
                value={item.status}
                onChange={(e) => handleStatus(item.id, e.target.value as LearningIntervention['status'])}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 shrink-0"
              >
                <option value="Active">Active</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
                <option value="Dismissed">Dismissed</option>
              </select>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ---------- Organisations ----------
export function AdminOrganisationsPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [orgs, setOrgs] = useState<Organisation[]>([]);
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [description, setDescription] = useState('');

  const load = useCallback(async () => {
    const res = await api.adminListOrganisations();
    setOrgs(res.organisations);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.adminSaveOrganisation({ name, domain, description });
      setName('');
      setDomain('');
      setDescription('');
      onNotify('Organisation saved.');
      load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save organisation.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
          Organisations & Cohorts
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Isolate departments, institutions, or training teams under organisation-scoped access.
        </p>
      </div>

      <form onSubmit={handleCreate} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Organisation name" className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <input required value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="Email domain (e.g., acme.edu)" className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short description" className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <div>
          <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer">
            <Building2 className="w-4 h-4" /> Create Organisation
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {orgs.length === 0 ? (
          <p className="text-sm text-slate-500 p-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 md:col-span-2 text-center">
            No organisations configured yet.
          </p>
        ) : (
          orgs.map((o) => (
            <div key={o.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-1.5">
              <div className="flex justify-between gap-2">
                <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">{o.name}</h3>
                <span className="text-xs px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                  {o.memberCount || 0} members
                </span>
              </div>
              <p className="text-xs text-slate-500">{o.domain}</p>
              {o.description && <p className="text-xs text-slate-600 dark:text-slate-300">{o.description}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ---------- Reports (CSV & Printable PDF) ----------
export function AdminReportsPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [type, setType] = useState<'users' | 'assessments' | 'skills' | 'interventions' | 'activity'>('users');
  const [report, setReport] = useState<{ title: string; headers: string[]; rows: Array<Array<string | number>>; generatedAt: string } | null>(null);

  useEffect(() => {
    api.adminGetReport(type).then(setReport).catch((err) => onNotify(err.message));
  }, [type, onNotify]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
            Reports & Exports
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Download spreadsheet-safe CSV exports or print clean PDF snapshots from live records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => api.adminDownloadReportCsv(type).catch((e) => onNotify(e.message))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </button>
        </div>
      </div>

      <div className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
        {(['users', 'assessments', 'skills', 'interventions', 'activity'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setType(t)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
              type === t ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {report && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex justify-between text-xs text-slate-500">
            <span className="font-semibold text-slate-900 dark:text-slate-100">{report.title}</span>
            <span>{report.rows.length} row(s) · Generated {new Date(report.generatedAt).toLocaleString()}</span>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
              <tr>
                {report.headers.map((h) => (
                  <th key={h} className="px-3.5 py-2.5 font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {report.rows.slice(0, 100).map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {String(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- Notifications Centre ----------
export function AdminNotificationsPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [items, setItems] = useState<PlatformNotification[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [targetAll, setTargetAll] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [channel, setChannel] = useState<'in_app' | 'email'>('in_app');

  const load = useCallback(async () => {
    const [ntfRes, usrRes] = await Promise.all([
      api.adminListNotifications(),
      api.adminListUsers({ pageSize: 100 }),
    ]);
    setItems(ntfRes.notifications);
    setUsers(usrRes.users);
    if (!selectedUserId && usrRes.users[0]) setSelectedUserId(usrRes.users[0].id);
  }, [selectedUserId]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.adminSendNotification({
        targetAllStudents: targetAll,
        recipientUserIds: targetAll ? undefined : [selectedUserId],
        title,
        message,
        channel,
        type: 'announcement',
      });
      setTitle('');
      setMessage('');
      onNotify(
        res.emailProviderNotice || `Sent ${res.sentCount} in-app notification(s).`,
      );
      load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send notification.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
          Notifications & Announcements
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Deliver real-time in-app notices to individuals or all active learners.
        </p>
      </div>

      <form onSubmit={handleSend} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={targetAll} onChange={(e) => setTargetAll(e.target.checked)} />
            Send to all active learners
          </label>
          <select value={channel} onChange={(e) => setChannel(e.target.value as 'in_app' | 'email')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
            <option value="in_app">In-App Delivery</option>
            <option value="email">Email (logs not_configured if no SMTP)</option>
          </select>
        </div>
        {!targetAll && (
          <select value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
            {users.map((u) => <option key={u.id} value={u.id}>{u.displayName} ({u.email})</option>)}
          </select>
        )}
        <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <textarea required rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write announcement or reminder..." className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer">
          <Bell className="w-3.5 h-3.5" /> Send Notification
        </button>
      </form>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {items.length === 0 ? (
          <p className="text-sm text-slate-500 p-8 text-center">No notifications sent yet.</p>
        ) : (
          items.map((n) => (
            <div key={n.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{n.title}</p>
                <p className="text-slate-600 dark:text-slate-400">To: {n.recipientName || n.recipientUserId} · {n.message}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`px-2 py-0.5 rounded font-medium ${n.deliveryStatus === 'delivered' ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'}`}>
                  {n.deliveryStatus}
                </span>
                <span className="text-slate-400">{new Date(n.createdAt).toLocaleString()}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ---------- Audit Logs ----------
export function AdminAuditLogsPage() {
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [resourceFilter, setResourceFilter] = useState('all');

  useEffect(() => {
    api
      .adminGetAuditLogs({ resourceType: resourceFilter })
      .then((res) => setAuditLogs(res.auditLogs || []))
      .catch(() => {});
  }, [resourceFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
            Audit Logs
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Immutable record of administrative changes, evaluations, and access updates.
          </p>
        </div>
        <select
          value={resourceFilter}
          onChange={(e) => setResourceFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="all">All Resource Types</option>
          <option value="user">Users</option>
          <option value="assessment">Assessments</option>
          <option value="assignment">Assignments</option>
          <option value="submission">Evaluations</option>
          <option value="intervention">Interventions</option>
          <option value="notification">Notifications</option>
          <option value="organisation">Organisations</option>
          <option value="course">Courses</option>
          <option value="skill">Skills</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {auditLogs.length === 0 ? (
          <p className="text-sm text-slate-500 p-8 text-center">
            No administrative audit events logged yet.
          </p>
        ) : (
          auditLogs.map((log) => (
            <div key={log.id} className="p-4 space-y-1 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    {log.action}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                    {log.resourceType}
                  </span>
                </div>
                <span className="text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                Actor: <strong>{log.actorName}</strong> ({log.actorRole})
                {log.reason ? ` · Reason: ${log.reason}` : ''}
              </p>
              {log.updatedValue !== undefined && (
                <p className="font-mono text-[11px] text-slate-500 bg-slate-50 dark:bg-slate-800/60 p-2 rounded break-all">
                  {JSON.stringify(log.updatedValue)}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ---------- Settings & RBAC Matrix ----------
export function AdminSettingsPage() {
  const [matrix, setMatrix] = useState<Record<UserRole, string[]> | null>(null);

  useEffect(() => {
    api.adminGetPermissions().then((res) => setMatrix(res.matrix)).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
          Access Control & Platform Settings
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Server-enforced role permissions matrix and privacy monitoring configuration.
        </p>
      </div>

      <div className="flex items-start gap-3 p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs text-blue-900 dark:text-blue-200">
        <Shield className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" />
        <span>
          Passwords are hashed using scrypt and are never exposed to administrators. All role and permission checks are enforced strictly on backend API routes.
        </span>
      </div>

      {matrix && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Granted Backend Permissions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {Object.entries(matrix).map(([role, perms]) => (
                <tr key={role}>
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100 capitalize whitespace-nowrap">
                    {role.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {perms.length === 0 ? 'Student workspace only' : perms.join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
