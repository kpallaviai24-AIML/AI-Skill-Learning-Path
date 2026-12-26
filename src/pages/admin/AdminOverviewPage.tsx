import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  RefreshCw,
  TrendingUp,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../api';
import type { AdminOverviewData } from '../../types';
import type { AdminNavId } from '../../utils/navigation';

interface AdminOverviewPageProps {
  onNavigate: (nav: AdminNavId) => void;
  onOpenUser: (userId: string) => void;
}

const DATE_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'custom', label: 'Custom' },
] as const;

export function AdminOverviewPage({ onNavigate, onOpenUser }: AdminOverviewPageProps) {
  const [range, setRange] = useState<string>('30d');
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.adminGetOverview({
        range,
        start: range === 'custom' ? customStart : undefined,
        end: range === 'custom' ? customEnd : undefined,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, [range, customStart, customEnd]);

  useEffect(() => {
    load();
  }, [load]);

  const kpis = data?.kpis;
  const kpiCards = kpis
    ? [
        { label: 'Total Registered Users', value: kpis.totalRegisteredUsers, icon: Users, tone: 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50' },
        { label: 'Active Users', value: kpis.activeUsers, icon: UserCheck, tone: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50' },
        { label: 'Currently Online', value: kpis.onlineUsers, icon: Wifi, tone: 'text-cyan-700 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/50' },
        { label: 'New Registrations', value: kpis.newRegistrations, icon: UserPlus, tone: 'text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50' },
        { label: 'Inactive Users', value: kpis.inactiveUsers, icon: UserMinus, tone: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800' },
        { label: 'Enrolled Courses', value: kpis.totalEnrolledCourses, icon: BookOpen, tone: 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50' },
        { label: 'Courses In Progress', value: kpis.coursesInProgress, icon: Clock, tone: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50' },
        { label: 'Completed Courses', value: kpis.completedCourses, icon: CheckCircle2, tone: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50' },
        { label: 'Pending Assessments', value: kpis.pendingAssessments, icon: ClipboardCheck, tone: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50' },
        { label: 'Completed Assessments', value: kpis.completedAssessments, icon: BarChart, tone: 'text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50' },
        {
          label: 'Average Assessment Score',
          value: kpis.averageAssessmentScore !== null ? `${kpis.averageAssessmentScore}%` : 'No attempts',
          icon: TrendingUp,
          tone: 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50',
        },
        { label: 'Learners Needing Support', value: kpis.usersRequiringSupport, icon: AlertTriangle, tone: 'text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/50' },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Header & Date Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
            Platform Overview
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live metrics computed directly from stored user, course, and assessment records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
            {DATE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setRange(p.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  range === p.id
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {range === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
          <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
            From
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
            To
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </label>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* 12 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-start justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                  {card.label}
                </p>
                <p className="font-display font-bold text-2xl text-slate-900 dark:text-slate-100">
                  {card.value}
                </p>
              </div>
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${card.tone}`}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </div>

      {data && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {data.presenceNote} Showing window: <span className="font-medium text-slate-700 dark:text-slate-200">{data.dateRange.label}</span>.
        </p>
      )}

      {/* Charts Row 1 */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                Daily Active Users & Registrations
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Unique authenticated users and new sign-ups per day
              </p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.charts.dailyActiveUsers}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="active" name="Active Users" stroke="#1d4ed8" fill="#1d4ed8" fillOpacity={0.18} />
                  <Area type="monotone" dataKey="registrations" name="New Users" stroke="#059669" fill="#059669" fillOpacity={0.15} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                Assessment Score Distribution
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Recorded score bands across all completed attempts
              </p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsBarChart data={data.charts.scoreDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="range" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Attempts" fill="#2563eb" radius={[6, 6, 0, 0]} />
                </RechartsBarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Charts Row 2 */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                Top Skill Gaps Across Learners
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Skills most frequently below required target proficiency
              </p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsBarChart data={data.charts.topSkillGaps} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis dataKey="skill" type="category" width={130} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="gapCount" name="Learners with gap" fill="#0284c7" radius={[0, 6, 6, 0]} />
                </RechartsBarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                Course Participation
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enrolled vs completed counts per catalog course
              </p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsBarChart data={data.charts.courseParticipation}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="enrolled" name="Enrolled" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="completed" name="Completed" fill="#059669" radius={[6, 6, 0, 0]} />
                </RechartsBarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Actionable Tables */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Learners Requiring Support
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Flagged from real readiness scores, failed checks, or inactivity
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('interventions')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Manage plans
              </button>
            </div>

            {data.learnersNeedingSupport.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                No learners currently flagged for additional support.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.learnersNeedingSupport.map((item) => (
                  <div key={item.userId} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenUser(item.userId)}
                        className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 truncate block cursor-pointer"
                      >
                        {item.name}
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {item.careerGoalTitle} · Readiness {item.readinessScore}%
                      </p>
                      <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">
                        {item.reasons.join(' · ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenUser(item.userId)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                    >
                      Open Profile
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Incomplete Assigned Assessments
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Scheduled, assigned, or in-progress learner assessments
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('assessments')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Assessments
              </button>
            </div>

            {data.incompleteAssessments.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                No pending assigned assessments right now.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.incompleteAssessments.map((asg) => (
                  <div key={asg.assignmentId} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {asg.assessmentTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {asg.learnerName} · {asg.dueDate ? `Due ${asg.dueDate.slice(0, 10)}` : 'No deadline'}
                      </p>
                    </div>
                    <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900 shrink-0">
                      {asg.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
