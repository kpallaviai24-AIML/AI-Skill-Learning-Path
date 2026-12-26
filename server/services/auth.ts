import crypto from 'node:crypto';
import { getLearners, getUsers, saveLearners, saveUsers } from '../store.ts';
import type { AuthUser, LearnerProfile, PublicUser, UserRole } from '../types.ts';

// Runtime-generated ephemeral signing key when AUTH_SECRET env var is omitted (never hardcoded secret)
const SIGNING_SECRET = process.env.AUTH_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const RESET_TTL_MS = 1000 * 60 * 15; // 15 minutes

const revokedTokens = new Set<string>();
const passwordResetTokens = new Map<string, { userId: string; expiresAt: number }>();

/**
 * Validates that an email address has valid syntax for any domain
 * (for example @gmail.com, @college.ac.in, @university.edu, etc.).
 */
export function validateEmailAddress(input: string): { normalized: string; valid: boolean; error?: string } {
  const normalized = (input || '').trim().toLowerCase();
  if (!normalized) {
    return { normalized, valid: false, error: 'Please enter your email address.' };
  }
  if (normalized.length > 254) {
    return { normalized, valid: false, error: 'Email address is too long.' };
  }
  if (/\s/.test(normalized)) {
    return { normalized, valid: false, error: 'Email address cannot contain spaces.' };
  }
  const parts = normalized.split('@');
  if (parts.length !== 2) {
    return {
      normalized,
      valid: false,
      error: 'Please enter a valid email address (e.g., name@gmail.com or name@college.ac.in).',
    };
  }
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return {
      normalized,
      valid: false,
      error: 'Please enter a valid email address.',
    };
  }
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) {
    return {
      normalized,
      valid: false,
      error: 'Email username contains invalid characters.',
    };
  }
  if (
    !domain ||
    domain.length > 253 ||
    !domain.includes('.') ||
    domain.startsWith('.') ||
    domain.endsWith('.') ||
    domain.includes('..')
  ) {
    return {
      normalized,
      valid: false,
      error: 'Please enter a valid email domain (e.g., @gmail.com, @college.ac.in, @university.edu).',
    };
  }
  const labels = domain.split('.');
  if (labels.some((l) => !l || l.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(l))) {
    return {
      normalized,
      valid: false,
      error: 'Please enter a valid email domain.',
    };
  }
  if (labels[labels.length - 1].length < 2) {
    return {
      normalized,
      valid: false,
      error: 'Please enter a valid email domain.',
    };
  }
  return { normalized, valid: true };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function signToken(user: AuthUser): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      role: user.role || 'student',
      learnerId: user.learnerId,
      isDemo: user.isDemo,
      exp: Date.now() + TOKEN_TTL_MS,
      jti: crypto.randomUUID(),
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyToken(
  token: string,
): { sub: string; role: UserRole; learnerId: string; isDemo: boolean } | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      sub: string;
      role?: UserRole;
      learnerId: string;
      isDemo: boolean;
      exp: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return {
      sub: parsed.sub,
      role: parsed.role || 'student',
      learnerId: parsed.learnerId,
      isDemo: Boolean(parsed.isDemo),
    };
  } catch {
    return null;
  }
}

export function revokeToken(token: string): void {
  if (token) revokedTokens.add(token);
}

const onlinePresence = new Map<string, number>();
const PRESENCE_TTL_MS = 1000 * 60 * 5; // 5 minutes

export function touchUserPresence(userId: string): void {
  if (!userId) return;
  onlinePresence.set(userId, Date.now());
}

export function isUserOnline(userId: string): boolean {
  const ts = onlinePresence.get(userId);
  if (!ts) return false;
  if (Date.now() - ts > PRESENCE_TTL_MS) {
    onlinePresence.delete(userId);
    return false;
  }
  return true;
}

export function removeUserPresence(userId: string): void {
  onlinePresence.delete(userId);
}

export function toPublicUser(user: AuthUser): PublicUser {
  const learner = getLearners().find((l) => l.id === user.learnerId);
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role || 'student',
    status: user.status || 'active',
    suspendedReason: user.suspendedReason,
    suspendedAt: user.suspendedAt,
    organisationId: user.organisationId,
    educationLevel: user.educationLevel || learner?.educationLevel,
    department: user.department || learner?.department,
    institution: user.institution || learner?.institution,
    learnerId: user.learnerId,
    isDemo: user.isDemo,
    emailVerified: Boolean(user.emailVerified),
    profileCompleted: learner ? learner.profileCompleted !== false : false,
    mustChangePassword: Boolean(user.mustChangePassword),
    mfaEnabled: Boolean(user.mfaEnabled),
    notificationPreferences: user.notificationPreferences,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    lastActiveAt: user.lastActiveAt,
  };
}

export function registerUser(input: {
  email: string;
  password: string;
  displayName: string;
  educationLevel?: string;
  department?: string;
  institution?: string;
  interests?: string[];
  careerGoalId?: string;
  customTargetRole?: string;
  role?: UserRole;
}): { user?: PublicUser; token?: string; learner?: LearnerProfile; error?: string } {
  const emailCheck = validateEmailAddress(input.email);
  if (!emailCheck.valid) {
    return { error: emailCheck.error };
  }
  const email = emailCheck.normalized;
  const displayName = input.displayName.trim();
  const password = input.password;
  const role: UserRole = input.role === 'professor' ? 'professor' : 'student';

  if (displayName.length < 2) {
    return { error: 'Full name must be at least 2 characters.' };
  }
  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters long.' };
  }

  const users = getUsers();
  if (users.some((u) => u.email.toLowerCase() === email)) {
    return { error: 'An account with this email address already exists.' };
  }

  const now = new Date().toISOString();
  const userId = `user_${crypto.randomUUID().slice(0, 8)}`;
  const learnerId = `learner_${crypto.randomUUID().slice(0, 8)}`;

  const newLearner: LearnerProfile = {
    id: learnerId,
    userId,
    name: displayName,
    email,
    educationLevel: input.educationLevel?.trim() || 'Undergraduate',
    institution: input.institution?.trim() || '',
    department: input.department?.trim() || '',
    academicYear: '',
    interests: Array.isArray(input.interests) ? input.interests : [],
    careerGoalId: input.careerGoalId?.trim() || 'career_ml_engineer',
    customTargetRole: input.customTargetRole?.trim() || '',
    preferredLearningStyle: 'Hands-on Practice',
    preferredLanguage: 'English',
    learningPreferences: '',
    hoursPerWeek: 6,
    targetWeeks: 8,
    profileCompleted: Boolean(input.educationLevel && input.department),
    skills: [],
    assessmentHistory: [],
    roadmapProgress: {},
    updatedAt: now,
  };

  const newUser: AuthUser = {
    id: userId,
    email,
    displayName,
    role,
    educationLevel: input.educationLevel?.trim(),
    department: input.department?.trim(),
    institution: input.institution?.trim(),
    passwordHash: hashPassword(password),
    learnerId,
    isDemo: false,
    emailVerified: false,
    createdAt: now,
  };

  const learners = getLearners();
  learners.push(newLearner);
  saveLearners(learners);

  users.push(newUser);
  saveUsers(users);

  return {
    user: toPublicUser(newUser),
    token: signToken(newUser),
    learner: newLearner,
  };
}

export function loginUser(input: {
  email: string;
  password: string;
}): { user?: PublicUser; token?: string; error?: string; code?: string } {
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (!email || !password) {
    return { error: 'Email address and password are required.' };
  }
  const emailCheck = validateEmailAddress(email);
  if (!emailCheck.valid) {
    return { error: emailCheck.error };
  }

  const users = getUsers();
  const idx = users.findIndex((u) => u.email.toLowerCase() === email);
  const found = idx >= 0 ? users[idx] : undefined;
  if (!found || found.isDemo || !verifyPassword(password, found.passwordHash)) {
    return { error: 'Invalid email address or password.' };
  }
  if (found.status === 'suspended') {
    return {
      error: found.suspendedReason
        ? `This account is suspended: ${found.suspendedReason}`
        : 'This account has been suspended by an administrator.',
      code: 'ACCOUNT_SUSPENDED',
    };
  }

  const now = new Date().toISOString();
  users[idx] = { ...found, lastLoginAt: now, lastActiveAt: now };
  saveUsers(users);
  touchUserPresence(found.id);

  return {
    user: toPublicUser(users[idx]),
    token: signToken(users[idx]),
  };
}

export function loginDemoUser(role: UserRole = 'student'): { user: PublicUser; token: string } | null {
  const users = getUsers();
  const normalizedTarget = role === 'super_admin' ? 'admin' : role === 'instructor' ? 'professor' : role;
  const idx = users.findIndex(
    (u) => u.isDemo && ((u.role || 'student') === role || (u.role || 'student') === normalizedTarget),
  );
  const fallbackIdx = idx >= 0 ? idx : users.findIndex((u) => u.isDemo);
  if (fallbackIdx < 0) return null;
  const now = new Date().toISOString();
  users[fallbackIdx] = { ...users[fallbackIdx], lastLoginAt: now, lastActiveAt: now };
  saveUsers(users);
  touchUserPresence(users[fallbackIdx].id);
  return {
    user: toPublicUser(users[fallbackIdx]),
    token: signToken(users[fallbackIdx]),
  };
}

export function requestPasswordReset(emailInput: string): {
  resetToken?: string;
  expiresAt?: string;
  error?: string;
} {
  const check = validateEmailAddress(emailInput);
  if (!check.valid) {
    return { error: check.error };
  }
  const email = check.normalized;
  const users = getUsers();
  const user = users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    return { error: 'No registered account matches this email address.' };
  }
  if (user.isDemo) {
    return { error: 'Demo accounts do not use passwords and cannot be reset.' };
  }

  const token = crypto.randomBytes(16).toString('hex');
  const expiresAt = Date.now() + RESET_TTL_MS;
  passwordResetTokens.set(token, { userId: user.id, expiresAt });

  return {
    resetToken: token,
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

export function resetPasswordWithToken(
  token: string,
  newPassword: string,
): { success?: boolean; error?: string } {
  if (!token || !token.trim()) {
    return { error: 'Reset token is required.' };
  }
  if (!newPassword || newPassword.length < 6) {
    return { error: 'New password must be at least 6 characters long.' };
  }

  const entry = passwordResetTokens.get(token.trim());
  if (!entry) {
    return { error: 'Invalid or already used password reset token.' };
  }
  if (Date.now() > entry.expiresAt) {
    passwordResetTokens.delete(token.trim());
    return { error: 'Password reset token has expired. Request a new token.' };
  }

  const users = getUsers();
  const idx = users.findIndex((u) => u.id === entry.userId);
  if (idx === -1) {
    return { error: 'Account no longer exists.' };
  }

  users[idx] = { ...users[idx], passwordHash: hashPassword(newPassword) };
  saveUsers(users);
  passwordResetTokens.delete(token.trim());
  return { success: true };
}

export function getAuthUserRecord(userId: string): AuthUser | null {
  return getUsers().find((u) => u.id === userId) || null;
}

export function updateUserLastActive(userId: string): void {
  touchUserPresence(userId);
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return;
  const last = users[idx].lastActiveAt ? new Date(users[idx].lastActiveAt!).getTime() : 0;
  // Throttle disk writes to once per minute per user
  if (Date.now() - last > 60_000) {
    users[idx] = { ...users[idx], lastActiveAt: new Date().toISOString() };
    saveUsers(users);
  }
}

export function getUserById(userId: string): PublicUser | null {
  const user = getUsers().find((u) => u.id === userId);
  return user ? toPublicUser(user) : null;
}

export function listPublicUsers(): PublicUser[] {
  return getUsers().map(toPublicUser);
}

export function updateUserRole(userId: string, role: UserRole): PublicUser | null {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  users[idx] = { ...users[idx], role };
  saveUsers(users);
  return toPublicUser(users[idx]);
}

export function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): { success?: boolean; error?: string } {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return { error: 'Account not found.' };
  const user = users[idx];
  if (user.isDemo) {
    return { error: 'Demo accounts do not use passwords and cannot be modified.' };
  }
  if (!verifyPassword(currentPassword, user.passwordHash)) {
    return { error: 'Current password is incorrect.' };
  }
  if (!newPassword || newPassword.length < 6) {
    return { error: 'New password must be at least 6 characters long.' };
  }
  users[idx] = { ...user, passwordHash: hashPassword(newPassword) };
  saveUsers(users);
  return { success: true };
}
