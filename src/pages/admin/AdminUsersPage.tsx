import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  ClipboardPlus,
  Download,
  Edit3,
  HeartHandshake,
  Search,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { api } from '../../api';
import type {
  AdminUserRow,
  CareerGoal,
  Organisation,
  Skill,
  UserRole,
} from '../../types';
import type { AdminNavId } from '../../utils/navigation';

interface AdminUsersPageProps {
  careers: CareerGoal[];
  skills: Skill[];
  initialUserId?: string | null;
  onClearInitialUser?: () => void;
  onNavigate: (nav: AdminNavId) => void;
  onNotify: (msg: string) => void;
  canManageRoles: boolean;
}

export function AdminUsersPage({
  careers,
  skills,
  initialUserId,
  onClearInitialUser,
  onNavigate,
  onNotify,
  canManageRoles,
}: AdminUsersPageProps) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [orgs, setOrgs] = useState<Organisation[]>([]);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [careerFilter, setCareerFilter] = useState('all');
  const [supportOnly, setSupportOnly] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // User 360 Drawer
  const [activeUserId, setActiveUserId] = useState<string | null>(initialUserId || null);
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof api.adminGetUser360>> | null>(null);
  const [timelineFilter, setTimelineFilter] = useState('all');
  const [detailLoading, setDetailLoading] = useState(false);

  // Inline action modals inside User 360
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({ displayName: '', department: '', educationLevel: '', careerGoalId: '', organisationId: '' });
  const [notifyForm, setNotifyForm] = useState<{ open: boolean; title: string; message: string }>({ open: false, title: '', message: '' });
  const [suspendForm, setSuspendForm] = useState<{ open: boolean; reason: string }>({ open: false, reason: '' });
  const [interventionForm, setInterventionForm] = useState<{ open: boolean; reason: string; targetNote: string; followUpDate: string; skillId: string }>({
    open: false,
    reason: '',
    targetNote: '',
    followUpDate: '',
    skillId: '',
  });

  useEffect(() => {
    if (initialUserId) {
      setActiveUserId(initialUserId);
      onClearInitialUser?.();
    }
  }, [initialUserId, onClearInitialUser]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, orgRes] = await Promise.all([
        api.adminListUsers({
          search: search || undefined,
          role: roleFilter,
          status: statusFilter,
          careerGoalId: careerFilter,
          supportOnly,
          page,
          pageSize: 20,
        }),
        api.adminListOrganisations().catch(() => ({ organisations: [] as Organisation[] })),
      ]);
      setUsers(res.users);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      setOrgs(orgRes.organisations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter, careerFilter, supportOnly, page]);

  useEffect(() => {
    const t = window.setTimeout(loadUsers, 180);
    return () => window.clearTimeout(t);
  }, [loadUsers]);

  const loadUserDetail = useCallback(async (userId: string) => {
    setDetailLoading(true);
    try {
      const res = await api.adminGetUser360(userId, { eventType: timelineFilter });
      setDetail(res);
      setEditForm({
        displayName: res.user.displayName,
        department: res.user.department || '',
        educationLevel: res.user.educationLevel || '',
        careerGoalId: res.learner?.careerGoalId || '',
        organisationId: res.user.organisationId || '',
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load user profile.');
    } finally {
      setDetailLoading(false);
    }
  }, [timelineFilter, onNotify]);

  useEffect(() => {
    if (activeUserId) loadUserDetail(activeUserId);
    else setDetail(null);
  }, [activeUserId, loadUserDetail]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  const handleBulkAction = async (action: 'suspend' | 'reactivate') => {
    if (selectedIds.length === 0) return;
    try {
      const res = await api.adminBulkUsersAction({
        action,
        userIds: selectedIds,
        reason: action === 'suspend' ? 'Bulk administrative action' : undefined,
      });
      onNotify(`${action === 'suspend' ? 'Suspended' : 'Reactivated'} ${res.succeeded} of ${res.total} account(s).`);
      setSelectedIds([]);
      loadUsers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk action failed.');
    }
  };

  const handleSaveEdit = async () => {
    if (!activeUserId) return;
    try {
      await api.adminUpdateUser(activeUserId, {
        displayName: editForm.displayName,
        department: editForm.department,
        educationLevel: editForm.educationLevel,
        careerGoalId: editForm.careerGoalId || undefined,
        organisationId: editForm.organisationId || null,
      });
      setEditMode(false);
      onNotify('User profile updated.');
      loadUserDetail(activeUserId);
      loadUsers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update user.');
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    try {
      await api.adminUpdateUserRole(userId, role);
      onNotify(`Updated role to ${role}.`);
      loadUserDetail(userId);
      loadUsers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not change role.');
    }
  };

  const handleToggleStatus = async (status: 'active' | 'suspended') => {
    if (!activeUserId) return;
    try {
      await api.adminSetUserStatus(activeUserId, status, suspendForm.reason || undefined);
      setSuspendForm({ open: false, reason: '' });
      onNotify(`Account marked ${status}.`);
      loadUserDetail(activeUserId);
      loadUsers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status change failed.');
    }
  };

  const handleSendNotification = async () => {
    if (!activeUserId || !notifyForm.title.trim() || !notifyForm.message.trim()) return;
    try {
      await api.adminSendNotification({
        recipientUserIds: [activeUserId],
        title: notifyForm.title,
        message: notifyForm.message,
        type: 'announcement',
      });
      setNotifyForm({ open: false, title: '', message: '' });
      onNotify('In-app notification delivered.');
      loadUserDetail(activeUserId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send notification.');
    }
  };

  const handleCreateIntervention = async () => {
    if (!activeUserId || !interventionForm.reason.trim()) return;
    try {
      await api.adminCreateIntervention({
        userId: activeUserId,
        reason: interventionForm.reason,
        targetNote: interventionForm.targetNote,
        followUpDate: interventionForm.followUpDate || undefined,
        prerequisiteSkillIds: interventionForm.skillId ? [interventionForm.skillId] : [],
      });
      setInterventionForm({ open: false, reason: '', targetNote: '', followUpDate: '', skillId: '' });
      onNotify('Learning support plan created.');
      loadUserDetail(activeUserId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create support plan.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
            Users & Learner Profiles
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {total} registered account(s). Open any row to review skills, assessments, and timeline.
          </p>
        </div>
        <button
          type="button"
          onClick={() => api.adminDownloadReportCsv('users').catch((e) => onNotify(e.message))}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search name, email, department, or goal..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => { setPage(1); setRoleFilter(e.target.value); }}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Roles</option>
          <option value="student">Student</option>
          <option value="instructor">Instructor</option>
          <option value="professor">Professor</option>
          <option value="assessment_manager">Assessment Manager</option>
          <option value="org_admin">Org Admin</option>
          <option value="platform_admin">Platform Admin</option>
          <option value="admin">Admin</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <select
          value={careerFilter}
          onChange={(e) => { setPage(1); setCareerFilter(e.target.value); }}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Career Goals</option>
          {careers.map((c) => (
            <option key={c.id} value={c.id}>{c.title}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={supportOnly}
            onChange={(e) => { setPage(1); setSupportOnly(e.target.checked); }}
            className="rounded border-slate-300"
          />
          Show learners requiring support only
        </label>

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {selectedIds.length} selected:
            </span>
            <button
              type="button"
              onClick={() => handleBulkAction('reactivate')}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-medium cursor-pointer"
            >
              Reactivate
            </button>
            <button
              type="button"
              onClick={() => handleBulkAction('suspend')}
              className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-medium cursor-pointer"
            >
              Suspend
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
            <tr>
              <th className="px-3 py-3 w-8">
                <input
                  type="checkbox"
                  aria-label="Select all users"
                  checked={users.length > 0 && selectedIds.length === users.length}
                  onChange={(e) => setSelectedIds(e.target.checked ? users.map((u) => u.id) : [])}
                />
              </th>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Career Goal</th>
              <th className="px-4 py-3 font-medium">Readiness</th>
              <th className="px-4 py-3 font-medium">Assessments</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading && users.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500 text-xs">
                  Loading users...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500 text-xs">
                  No users match the current filters.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(u.id)}
                      onChange={() => toggleSelect(u.id)}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${u.isOnline ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                        title={u.isOnline ? 'Active now' : 'Offline'}
                      />
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{u.displayName}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300 capitalize">
                    {u.role.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                    {u.careerGoalTitle}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-blue-700 dark:bg-blue-400"
                          style={{ width: `${u.readinessScore}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {u.readinessScore}%
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {u.completedAssessmentsCount} done · {u.pendingAssessmentsCount} pending
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1 items-start">
                      <span
                        className={`text-xs px-2 py-0.5 rounded font-medium ${
                          u.status === 'suspended'
                            ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {u.status}
                      </span>
                      {u.needsSupport && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                          <AlertTriangle className="w-3 h-3" /> Needs support
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setActiveUserId(u.id)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                    >
                      View 360
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* User 360 Slide-Over */}
      {activeUserId && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setActiveUserId(null)} />
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 h-full overflow-y-auto border-l border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-6 z-10">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-slate-100">
                  {detail?.user.displayName || 'Loading profile...'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {detail?.user.email} · {detail?.metrics.careerGoalTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveUserId(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <p className="text-sm text-slate-500 py-8 text-center">Loading learner overview...</p>
            ) : (
              <>
                {/* Quick Actions */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setEditMode((e) => !e)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('assessments')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <ClipboardPlus className="w-3.5 h-3.5" /> Assign Assessment
                  </button>
                  <button
                    type="button"
                    onClick={() => setInterventionForm((f) => ({ ...f, open: !f.open }))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                  >
                    <HeartHandshake className="w-3.5 h-3.5" /> Support Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifyForm((f) => ({ ...f, open: !f.open }))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Bell className="w-3.5 h-3.5" /> Notify
                  </button>
                  {detail.user.status === 'suspended' ? (
                    <button
                      type="button"
                      onClick={() => handleToggleStatus('active')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" /> Reactivate
                    </button>
                  ) : !detail.user.isDemo ? (
                    <button
                      type="button"
                      onClick={() => setSuspendForm((f) => ({ ...f, open: !f.open }))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-red-300 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <UserX className="w-3.5 h-3.5" /> Suspend
                    </button>
                  ) : null}
                </div>

                {/* Edit Profile Form */}
                {editMode && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Edit User Details</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        value={editForm.displayName}
                        onChange={(e) => setEditForm({ ...editForm, displayName: e.target.value })}
                        placeholder="Full name"
                        className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                      />
                      <input
                        value={editForm.department}
                        onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                        placeholder="Department"
                        className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                      />
                      <select
                        value={editForm.careerGoalId}
                        onChange={(e) => setEditForm({ ...editForm, careerGoalId: e.target.value })}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                      >
                        <option value="">Select career goal</option>
                        {careers.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                      </select>
                      <select
                        value={editForm.organisationId}
                        onChange={(e) => setEditForm({ ...editForm, organisationId: e.target.value })}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                      >
                        <option value="">No organisation</option>
                        {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                      </select>
                    </div>
                    {canManageRoles && (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-slate-600 dark:text-slate-300">Role:</span>
                        <select
                          value={detail.user.role}
                          onChange={(e) => handleRoleChange(detail.user.id, e.target.value as UserRole)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                        >
                          <option value="student">Student</option>
                          <option value="instructor">Instructor</option>
                          <option value="professor">Professor</option>
                          <option value="assessment_manager">Assessment Manager</option>
                          <option value="org_admin">Org Admin</option>
                          <option value="platform_admin">Platform Admin</option>
                          <option value="admin">Super Admin</option>
                        </select>
                      </div>
                    )}
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setEditMode(false)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 cursor-pointer">Cancel</button>
                      <button type="button" onClick={handleSaveEdit} className="px-3 py-1.5 text-xs rounded-lg bg-blue-700 text-white font-medium cursor-pointer">Save Changes</button>
                    </div>
                  </div>
                )}

                {suspendForm.open && (
                  <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 space-y-2.5">
                    <h4 className="text-xs font-semibold text-red-800 dark:text-red-200">Suspend Account</h4>
                    <input
                      value={suspendForm.reason}
                      onChange={(e) => setSuspendForm({ ...suspendForm, reason: e.target.value })}
                      placeholder="Reason for suspension (recorded in audit trail)"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900"
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setSuspendForm({ open: false, reason: '' })} className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 cursor-pointer">Cancel</button>
                      <button type="button" onClick={() => handleToggleStatus('suspended')} className="px-3 py-1.5 text-xs rounded-lg bg-red-600 text-white font-medium cursor-pointer">Confirm Suspend</button>
                    </div>
                  </div>
                )}

                {notifyForm.open && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Send In-App Notification</h4>
                    <input
                      value={notifyForm.title}
                      onChange={(e) => setNotifyForm({ ...notifyForm, title: e.target.value })}
                      placeholder="Notification title"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                    />
                    <textarea
                      rows={2}
                      value={notifyForm.message}
                      onChange={(e) => setNotifyForm({ ...notifyForm, message: e.target.value })}
                      placeholder="Write your message to this learner..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setNotifyForm({ open: false, title: '', message: '' })} className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 cursor-pointer">Cancel</button>
                      <button type="button" onClick={handleSendNotification} className="px-3 py-1.5 text-xs rounded-lg bg-blue-700 text-white font-medium cursor-pointer">Send</button>
                    </div>
                  </div>
                )}

                {interventionForm.open && (
                  <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-2.5">
                    <h4 className="text-xs font-semibold text-amber-900 dark:text-amber-200">Create Learning Support Plan</h4>
                    <input
                      value={interventionForm.reason}
                      onChange={(e) => setInterventionForm({ ...interventionForm, reason: e.target.value })}
                      placeholder="Reason (e.g., Needs reinforcement in Statistics)"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={interventionForm.skillId}
                        onChange={(e) => setInterventionForm({ ...interventionForm, skillId: e.target.value })}
                        className="px-3 py-2 text-xs rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900"
                      >
                        <option value="">Target skill (optional)</option>
                        {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                      <input
                        type="date"
                        value={interventionForm.followUpDate}
                        onChange={(e) => setInterventionForm({ ...interventionForm, followUpDate: e.target.value })}
                        className="px-3 py-2 text-xs rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={interventionForm.targetNote}
                      onChange={(e) => setInterventionForm({ ...interventionForm, targetNote: e.target.value })}
                      placeholder="Action note or recommended study focus"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900"
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setInterventionForm({ open: false, reason: '', targetNote: '', followUpDate: '', skillId: '' })} className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 cursor-pointer">Cancel</button>
                      <button type="button" onClick={handleCreateIntervention} className="px-3 py-1.5 text-xs rounded-lg bg-amber-600 text-white font-medium cursor-pointer">Save Plan</button>
                    </div>
                  </div>
                )}

                {/* Metrics Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <p className="text-[11px] text-slate-500">Readiness</p>
                    <p className="font-display font-bold text-lg text-slate-900 dark:text-slate-100">{detail.metrics.readinessScore}%</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <p className="text-[11px] text-slate-500">Skills Logged</p>
                    <p className="font-display font-bold text-lg text-slate-900 dark:text-slate-100">{detail.skillInventory.length}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <p className="text-[11px] text-slate-500">Assessments</p>
                    <p className="font-display font-bold text-lg text-slate-900 dark:text-slate-100">{detail.learner?.assessmentHistory?.length || 0}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <p className="text-[11px] text-slate-500">Avg Score</p>
                    <p className="font-display font-bold text-lg text-slate-900 dark:text-slate-100">
                      {detail.metrics.averageScorePercent !== null ? `${detail.metrics.averageScorePercent}%` : '—'}
                    </p>
                  </div>
                </div>

                {/* Skill Inventory */}
                <div className="space-y-2.5">
                  <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                    Skill Evidence Inventory
                  </h4>
                  {detail.skillInventory.length === 0 ? (
                    <p className="text-xs text-slate-500">No skills recorded yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {detail.skillInventory.map((s) => (
                        <div key={s.skillId} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">{s.skillName}</span>
                            <span className="font-medium text-blue-700 dark:text-blue-400">L{s.effectiveLevel}/5</span>
                          </div>
                          <p className="text-slate-500 capitalize">
                            {(s.evidenceSource || 'self_reported').replace('_', ' ')}
                            {s.verifiedBy ? ` · by ${s.verifiedBy}` : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Assessment History */}
                <div className="space-y-2.5">
                  <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                    Assessment History
                  </h4>
                  {(detail.learner?.assessmentHistory || []).length === 0 ? (
                    <p className="text-xs text-slate-500">No completed assessments yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {(detail.learner?.assessmentHistory || []).map((att) => (
                        <div key={att.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {att.assessmentTitle || att.careerGoalTitle || 'Diagnostic Assessment'}
                            </p>
                            <p className="text-slate-500">
                              {new Date(att.attemptedAt).toLocaleString()} · {att.skillsEvaluated.join(', ')}
                            </p>
                          </div>
                          <span className="font-bold text-blue-700 dark:text-blue-400 shrink-0">
                            {att.scorePercent}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Activity Timeline */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                      Chronological Activity Timeline
                    </h4>
                    <select
                      value={timelineFilter}
                      onChange={(e) => setTimelineFilter(e.target.value)}
                      className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="all">All events</option>
                      <option value="sign">Sign-in/out</option>
                      <option value="profile">Profile</option>
                      <option value="assessment">Assessments</option>
                      <option value="progress">Progress</option>
                    </select>
                  </div>
                  {detail.timeline.length === 0 ? (
                    <p className="text-xs text-slate-500">No recorded events for this filter.</p>
                  ) : (
                    <div className="border-l-2 border-blue-200 dark:border-blue-900 pl-4 space-y-3">
                      {detail.timeline.map((ev) => (
                        <div key={ev.id} className="text-xs">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{ev.action}</p>
                          <p className="text-slate-600 dark:text-slate-400">{ev.details}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {new Date(ev.timestamp).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
