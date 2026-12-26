import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  ClipboardCheck,
  ClipboardList,
  FileBarChart2,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ScrollText,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { CareerGoal, PublicUser, Skill } from '../../types';
import type { AdminNavId } from '../../utils/navigation';
import { AdminOverviewPage } from './AdminOverviewPage';
import { AdminUsersPage } from './AdminUsersPage';
import { AdminActivityPage } from './AdminActivityPage';
import { AdminAssessmentsPage } from './AdminAssessmentsPage';
import { AdminResultsPage } from './AdminResultsPage';
import { AdminSkillAnalyticsPage } from './AdminSkillAnalyticsPage';
import { AdminSecurityCentrePage } from './AdminSecurityCentrePage';
import {
  AdminAuditLogsPage,
  AdminCoursesPage,
  AdminInterventionsPage,
  AdminNotificationsPage,
  AdminOrganisationsPage,
  AdminReportsPage,
  AdminSettingsPage,
} from './AdminGovernancePages';

interface AdminLayoutProps {
  user: PublicUser;
  navId: AdminNavId;
  careers: CareerGoal[];
  skills: Skill[];
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onNavigate: (nav: AdminNavId) => void;
  onCatalogChanged: () => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
  toast: string | null;
  onDismissToast: () => void;
}

const ADMIN_NAV_ITEMS: Array<{
  id: AdminNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'activity', label: 'User Activity', icon: Activity },
  { id: 'assessments', label: 'Assessments', icon: ClipboardList },
  { id: 'results', label: 'Assessment Results', icon: ClipboardCheck },
  { id: 'skill-analytics', label: 'Skill Analytics', icon: BarChart3 },
  { id: 'courses', label: 'Courses', icon: BookOpen },
  { id: 'interventions', label: 'Learning Interventions', icon: HeartHandshake },
  { id: 'organisations', label: 'Organisations', icon: Building2 },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security Centre', icon: ShieldCheck },
  { id: 'audit-logs', label: 'Audit Logs', icon: ScrollText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AdminLayout({
  user,
  navId,
  careers,
  skills,
  darkMode,
  onToggleDarkMode,
  onNavigate,
  onCatalogChanged,
  onLogout,
  onNotify,
  toast,
  onDismissToast,
}: AdminLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [jumpUserId, setJumpUserId] = useState<string | null>(null);

  const canManageRoles = user.role === 'admin' || user.role === 'super_admin';

  const handleOpenUser = (userId: string) => {
    setJumpUserId(userId);
    onNavigate('users');
  };

  const renderLinks = () => (
    <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto" aria-label="Admin navigation">
      {ADMIN_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = navId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              onNavigate(item.id);
              setMobileOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
              active
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  const activeLabel = ADMIN_NAV_ITEMS.find((i) => i.id === navId)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shrink-0 sticky top-0 h-screen print:hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-700 text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
              SP
            </div>
            <div className="min-w-0">
              <span className="font-display font-bold text-base text-slate-900 dark:text-slate-100 block leading-tight">
                SkillPath AI
              </span>
              <span className="text-[11px] font-medium text-blue-700 dark:text-blue-400">
                Admin Control Centre
              </span>
            </div>
          </div>
        </div>

        {renderLinks()}

        <div className="p-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-white dark:bg-slate-900 h-full border-r border-slate-200 dark:border-slate-800 flex flex-col z-10">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="font-display font-bold text-base text-slate-900 dark:text-slate-100">
                Admin Control Centre
              </span>
              <button type="button" onClick={() => setMobileOpen(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderLinks()}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-red-600 cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sticky top-0 z-30 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display font-semibold text-base sm:text-lg text-slate-900 dark:text-slate-100 truncate">
              {activeLabel}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={onToggleDarkMode}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <div className="hidden sm:flex items-center gap-2 pl-2.5 pr-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">{user.displayName}</span>
              <span className="text-slate-400">·</span>
              <span className="capitalize text-blue-700 dark:text-blue-400 font-medium">
                {user.role.replace('_', ' ')}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto space-y-6">
          {toast && (
            <div
              role="status"
              className="px-4 py-3 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-sm flex items-center justify-between gap-4 border border-slate-700 print:hidden"
            >
              <span>{toast}</span>
              <button
                type="button"
                onClick={onDismissToast}
                className="text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {!user.isDemo && !user.mfaEnabled && navId !== 'security' && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-amber-900 dark:text-amber-200 font-medium">
                Recommended: enable TOTP multi-factor authentication to protect your administrator account.
              </span>
              <button
                type="button"
                onClick={() => onNavigate('security')}
                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-medium hover:bg-amber-700 cursor-pointer"
              >
                Open Security Centre
              </button>
            </div>
          )}

          {navId === 'overview' && (
            <AdminOverviewPage onNavigate={onNavigate} onOpenUser={handleOpenUser} />
          )}
          {navId === 'users' && (
            <AdminUsersPage
              careers={careers}
              skills={skills}
              initialUserId={jumpUserId}
              onClearInitialUser={() => setJumpUserId(null)}
              onNavigate={onNavigate}
              onNotify={onNotify}
              canManageRoles={canManageRoles}
            />
          )}
          {navId === 'activity' && <AdminActivityPage />}
          {navId === 'assessments' && (
            <AdminAssessmentsPage skills={skills} careers={careers} onNotify={onNotify} />
          )}
          {navId === 'results' && <AdminResultsPage onNotify={onNotify} />}
          {navId === 'skill-analytics' && <AdminSkillAnalyticsPage />}
          {navId === 'courses' && (
            <AdminCoursesPage
              skills={skills}
              careers={careers}
              onCatalogChanged={onCatalogChanged}
              onNotify={onNotify}
            />
          )}
          {navId === 'interventions' && (
            <AdminInterventionsPage skills={skills} onNotify={onNotify} />
          )}
          {navId === 'organisations' && <AdminOrganisationsPage onNotify={onNotify} />}
          {navId === 'reports' && <AdminReportsPage onNotify={onNotify} />}
          {navId === 'notifications' && <AdminNotificationsPage onNotify={onNotify} />}
          {navId === 'security' && (
            <AdminSecurityCentrePage
              user={user}
              onNotify={onNotify}
              onLogoutAll={onLogout}
            />
          )}
          {navId === 'audit-logs' && <AdminAuditLogsPage />}
          {navId === 'settings' && <AdminSettingsPage />}
        </main>
      </div>
    </div>
  );
}
