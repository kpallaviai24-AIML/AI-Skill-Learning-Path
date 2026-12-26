import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { api, setAuthToken } from '../api';
import {
  CAREER_INTERESTS,
  DEPARTMENTS,
  EDUCATION_LEVELS,
  getSuggestedRolesForInterests,
} from '../constants/profileOptions';
import type { CareerGoal, LearnerProfile, PageId, PublicUser } from '../types';

interface AuthPageProps {
  careers: CareerGoal[];
  onAuthenticated: (user: PublicUser, initialLearner?: LearnerProfile) => Promise<void> | void;
  onNavigate?: (page: PageId) => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

function isValidEmailSyntax(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || /\s/.test(normalized)) return false;
  const parts = normalized.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return false;
  }
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false;
  if (
    !domain ||
    domain.length > 253 ||
    !domain.includes('.') ||
    domain.startsWith('.') ||
    domain.endsWith('.') ||
    domain.includes('..')
  ) {
    return false;
  }
  const labels = domain.split('.');
  if (labels.some((l) => !l || l.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(l))) {
    return false;
  }
  return labels[labels.length - 1].length >= 2;
}

export function AuthPage({ careers, onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('login');

  // Sign-In state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Registration state
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [educationLevel, setEducationLevel] = useState<string>('Undergraduate');
  const [department, setDepartment] = useState<string>('Computer Science and Engineering');
  const [customDepartment, setCustomDepartment] = useState('');
  const [selectedInterests, setSelectedInterests] = useState<string[]>([
    'Artificial Intelligence',
    'Machine Learning',
  ]);
  const [selectedRoleLabel, setSelectedRoleLabel] = useState<string>('AI/ML Engineer');
  const [customRole, setCustomRole] = useState('');

  // Forgot password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [issuedResetToken, setIssuedResetToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const roleSuggestions = getSuggestedRolesForInterests(selectedInterests);
  const allOrderedRoles = [...roleSuggestions.matched, ...roleSuggestions.others];
  const passwordsMismatch = Boolean(confirmPassword && regPassword !== confirmPassword);

  const resetMessages = () => {
    setError(null);
    setNotice(null);
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    resetMessages();
    if (next !== 'forgot') {
      setIssuedResetToken(null);
      setCopiedToken(false);
    }
  };

  const toggleInterest = (interest: string) => {
    setSelectedInterests((prev) =>
      prev.includes(interest) ? prev.filter((item) => item !== interest) : [...prev, interest],
    );
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!isValidEmailSyntax(loginEmail)) {
      setError('Please enter a valid email address (for example, name@gmail.com or name@college.ac.in).');
      return;
    }
    if (!loginPassword) {
      setError('Please enter your password.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.login({ email: loginEmail.trim(), password: loginPassword });
      setAuthToken(res.token, true);
      await onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please check your credentials.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoStudent = async () => {
    resetMessages();
    setBusy(true);
    try {
      const res = await api.demoLogin('student');
      setAuthToken(res.token, false);
      await onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in is unavailable right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoAdmin = async () => {
    resetMessages();
    setBusy(true);
    try {
      const res = await api.demoLogin('admin');
      setAuthToken(res.token, false);
      await onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator sign-in is unavailable right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    const cleanedEmail = regEmail.trim().toLowerCase();
    if (!isValidEmailSyntax(cleanedEmail)) {
      setError('Please enter a valid email address (for example, name@gmail.com or name@college.ac.in).');
      return;
    }
    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (regPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    const finalDepartment = department === 'Other' ? customDepartment.trim() : department;
    if (!finalDepartment) {
      setError('Please enter your department name.');
      return;
    }
    const chosenRole = allOrderedRoles.find((r) => r.label === selectedRoleLabel);
    const careerGoalId = chosenRole?.careerGoalId || careers[0]?.id || 'career_ml_engineer';
    const finalCustomRole = selectedRoleLabel === 'Other' ? customRole.trim() : selectedRoleLabel;
    if (selectedRoleLabel === 'Other' && !customRole.trim()) {
      setError('Please enter your target role.');
      return;
    }

    setBusy(true);
    try {
      const res = await api.register({
        displayName: fullName.trim(),
        email: cleanedEmail,
        password: regPassword,
        educationLevel,
        department: finalDepartment,
        interests: selectedInterests,
        careerGoalId,
        customTargetRole: finalCustomRole,
        role: 'student',
      });
      setAuthToken(res.token, true);
      await onAuthenticated(res.user, res.learner);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!isValidEmailSyntax(forgotEmail)) {
      setError('Please enter a valid email address (e.g., name@gmail.com or name@college.ac.in).');
      return;
    }
    setBusy(true);
    try {
      const res = await api.forgotPassword(forgotEmail.trim());
      setIssuedResetToken(res.resetToken);
      setResetToken(res.resetToken);
      setNotice('Reset token generated. Choose a new password below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request password reset.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!resetToken.trim() || newPassword.length < 6) {
      setError('Enter the reset token and a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      await api.resetPassword({ token: resetToken.trim(), newPassword });
      switchMode('login');
      setLoginEmail(forgotEmail.trim());
      setResetToken('');
      setNewPassword('');
      setNotice('Your password has been updated. You can sign in now.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyToken = async () => {
    if (!issuedResetToken) return;
    try {
      await navigator.clipboard.writeText(issuedResetToken);
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      // Clipboard API may be blocked in restricted iframes; token remains visible to select manually.
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        {/* Left Welcome Panel */}
        <div className="lg:col-span-2 bg-blue-700 dark:bg-blue-900 text-white p-8 flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-white text-blue-700 font-display font-bold text-sm flex items-center justify-center">
                SP
              </div>
              <span className="font-display font-bold text-lg tracking-tight">SkillPath AI</span>
            </div>

            <div className="space-y-3">
              <h1 className="font-display font-bold text-2xl leading-tight">
                Your personalised student learning portal
              </h1>
              <p className="text-sm text-blue-100 leading-relaxed">
                Create your account or sign in with any email address (@gmail.com, @college.ac.in, .edu, and more) to take a quick skill test and get your learning path.
              </p>
            </div>
          </div>

          <div className="space-y-3 text-sm text-blue-50">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-200 shrink-0" />
              <span>Short skill test tailored to your role</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-200 shrink-0" />
              <span>Ordered learning path with free resources</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-200 shrink-0" />
              <span>Simple progress tracking in one place</span>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-3 p-6 sm:p-8 flex flex-col justify-center">
          {/* Tabs */}
          {mode !== 'forgot' && (
            <div className="flex border-b border-slate-200 dark:border-slate-800 mb-6 gap-6">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`pb-3 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'border-blue-700 text-blue-700 dark:text-blue-400 dark:border-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`pb-3 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'border-blue-700 text-blue-700 dark:text-blue-400 dark:border-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="mb-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200"
            >
              {notice}
            </div>
          )}

          {/* Sign In Form */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} noValidate className="space-y-4">
              <div>
                <h2 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
                  Welcome back
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Sign in using your email address and password.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(e) => {
                      setLoginEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="name@gmail.com or name@college.ac.in"
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      switchMode('forgot');
                      setForgotEmail(loginEmail);
                    }}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter your password"
                    className="w-full pl-3 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowLoginPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Signing in...' : 'Sign In'}
              </button>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-white dark:bg-slate-900 px-3 text-xs text-slate-400">or</span>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleDemoStudent}
                className="w-full py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer"
              >
                Continue with Demo Student Account
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleDemoAdmin}
                className="w-full py-2.5 text-sm font-medium border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 rounded-lg hover:bg-blue-100/70 dark:hover:bg-blue-950/50 transition-colors disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                Sign In to Admin Control Centre (Demo)
              </button>

              <p className="text-xs text-center text-slate-500 dark:text-slate-400 pt-1">
                New here?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                >
                  Create an account
                </button>
                <span className="mx-2 text-slate-300 dark:text-slate-700">|</span>
                <a
                  href="/admin/login"
                  className="text-slate-600 dark:text-slate-300 font-medium hover:text-blue-700 dark:hover:text-blue-400 hover:underline"
                >
                  Admin Sign In
                </a>
              </p>
            </form>
          )}

          {/* Direct Registration Form (Any valid email domain) */}
          {mode === 'register' && (
            <form onSubmit={handleRegister} noValidate className="space-y-4">
              <div>
                <h2 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
                  Create your student account
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Use Gmail, college email (.ac.in, .edu), or any valid email address.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="reg-name" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="e.g., Priya Sharma"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="reg-edu" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    Education Level
                  </label>
                  <select
                    id="reg-edu"
                    value={educationLevel}
                    onChange={(e) => setEducationLevel(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {EDUCATION_LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => {
                      setRegEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="name@gmail.com or name@college.ac.in"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-dept" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Department
                </label>
                <select
                  id="reg-dept"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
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
                    value={customDepartment}
                    onChange={(e) => setCustomDepartment(e.target.value)}
                    placeholder="Type your department"
                    className="mt-2 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Career Interests
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CAREER_INTERESTS.map((interest) => {
                    const active = selectedInterests.includes(interest);
                    return (
                      <button
                        key={interest}
                        type="button"
                        onClick={() => toggleInterest(interest)}
                        className={`px-2.5 py-1 text-xs rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 text-blue-700 dark:text-blue-300 font-medium'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {interest}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-role" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Target Role
                </label>
                <select
                  id="reg-role"
                  value={selectedRoleLabel}
                  onChange={(e) => setSelectedRoleLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {roleSuggestions.matched.map((r) => (
                    <option key={r.label} value={r.label}>
                      {r.label}
                    </option>
                  ))}
                  {roleSuggestions.others.length > 0 && (
                    <optgroup label="Other roles">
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
                    value={customRole}
                    onChange={(e) => setCustomRole(e.target.value)}
                    placeholder="Enter your target career role"
                    className="mt-2 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="reg-pass" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="reg-pass"
                      type={showRegPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full pl-3 pr-9 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowRegPassword((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                    >
                      {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <label htmlFor="reg-confirm" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    Confirm Password
                  </label>
                  <input
                    id="reg-confirm"
                    type={showRegPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className={`w-full px-3 py-2 text-sm rounded-lg border bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 ${
                      passwordsMismatch
                        ? 'border-red-400 dark:border-red-700'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {passwordsMismatch && (
                    <p className="text-xs text-red-600 dark:text-red-400">Passwords do not match.</p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || passwordsMismatch}
                className="w-full py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Creating account...' : 'Create Account'}
              </button>

              <p className="text-xs text-center text-slate-500 dark:text-slate-400">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </p>
            </form>
          )}

          {/* Forgot Password */}
          {mode === 'forgot' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </button>

              <div>
                <h2 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
                  Reset your password
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Enter your registered email address to generate a single-use reset token.
                </p>
              </div>

              {!issuedResetToken ? (
                <form onSubmit={handleForgotSubmit} noValidate className="space-y-4">
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      autoComplete="email"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="name@gmail.com or name@college.ac.in"
                      className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Generating token...' : 'Generate Reset Token'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} noValidate className="space-y-4">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Reset token (15 min expiry)</span>
                      <button
                        type="button"
                        onClick={handleCopyToken}
                        className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium cursor-pointer"
                      >
                        {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedToken ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <code className="block font-mono text-slate-900 dark:text-slate-100 break-all">
                      {issuedResetToken}
                    </code>
                  </div>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (at least 6 characters)"
                      className="w-full pl-3 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowNewPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Updating password...' : 'Update Password'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
