import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import {
  getAuditLogs,
  getAuthSessions,
  getSecurityEvents,
  getSystemSecurityConfig,
  getUsers,
  saveAuthSessions,
  saveSecurityEvents,
  saveSystemSecurityConfig,
  saveUsers,
} from '../store.ts';
import type {
  AuthSession,
  AuthUser,
  PublicUser,
  SecurityEvent,
  SystemSecurityConfig,
  UserRole,
} from '../types.ts';
import { hashPassword, toPublicUser, validateEmailAddress, verifyPassword } from './auth.ts';
import { isAdminRole, recordAuditLog } from './admin.ts';

export const ADMIN_SESSION_COOKIE = 'sp_admin_session';
export const LEARNER_SESSION_COOKIE = 'sp_session';
export const CSRF_COOKIE = 'sp_csrf';

// Per-email+IP in-memory rate limit tracking (sliding 15m window)
const loginAttempts = new Map<string, { count: number; firstAt: number; lastFailedAt: number }>();
const RATE_WINDOW_MS = 1000 * 60 * 15;
const MAX_REQUESTS_PER_WINDOW = 15;

// Short-lived MFA pre-auth challenges (5 minutes)
const mfaChallenges = new Map<
  string,
  { userId: string; ipAddress: string; userAgent: string; expiresAt: number }
>();

// Short-lived step-up grants (5 minutes)
const stepUpTokens = new Map<string, { userId: string; expiresAt: number }>();

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

export function generateTotpCode(secretBase32: string, timestampMs: number = Date.now(), stepSeconds = 30): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(codeInt % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secretBase32: string, submittedCode: string): boolean {
  const clean = (submittedCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean) || !secretBase32) return false;
  const now = Date.now();
  for (const windowOffset of [-1, 0, 1]) {
    const expected = generateTotpCode(secretBase32, now + windowOffset * 30_000);
    const a = Buffer.from(expected);
    const b = Buffer.from(clean);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }
  return false;
}

export function buildOtpAuthUri(email: string, secretBase32: string, issuer = 'SkillPath AI'): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secretBase32)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export function hashRecoveryCode(code: string): string {
  return crypto
    .createHash('sha256')
    .update(code.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .digest('hex');
}

export function generateRecoveryCodes(count = 8): { plain: string[]; hashes: string[] } {
  const plain: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 5)}-${raw.slice(5, 10)}`;
    plain.push(formatted);
    hashes.push(hashRecoveryCode(formatted));
  }
  return { plain, hashes };
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function validateStrongAdminPassword(password: string): { valid: boolean; error?: string } {
  if (!password || password.length < 12) {
    return { valid: false, error: 'Administrator password must be at least 12 characters long.' };
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return {
      valid: false,
      error: 'Administrator password must include uppercase, lowercase, number, and symbol characters.',
    };
  }
  const commonWeak = new Set(['admin123', 'password123', 'Admin@123456', 'SuperAdmin1!']);
  if (commonWeak.has(password)) {
    return { valid: false, error: 'Choose a unique password that is not commonly guessed.' };
  }
  return { valid: true };
}

export function recordSecurityEvent(event: Omit<SecurityEvent, 'id' | 'timestamp'>): SecurityEvent {
  const entry: SecurityEvent = {
    ...event,
    id: `sec_${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
  };
  const all = getSecurityEvents();
  all.unshift(entry);
  if (all.length > 3000) all.length = 3000;
  saveSecurityEvents(all);
  return entry;
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

function shouldUseSecureCookies(): boolean {
  return process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production';
}

export function setAuthCookies(
  res: Response,
  rawToken: string,
  csrfToken: string,
  isAdminSession: boolean,
  maxAgeSeconds: number,
): void {
  const secure = shouldUseSecureCookies();
  const cookieName = isAdminSession ? ADMIN_SESSION_COOKIE : LEARNER_SESSION_COOKIE;
  res.cookie(cookieName, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: maxAgeSeconds * 1000,
  });
  res.cookie(CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: maxAgeSeconds * 1000,
  });
}

export function clearAuthCookies(res: Response, clearAdmin = true, clearLearner = true): void {
  const secure = shouldUseSecureCookies();
  if (clearAdmin) {
    res.clearCookie(ADMIN_SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', secure, path: '/' });
  }
  if (clearLearner) {
    res.clearCookie(LEARNER_SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', secure, path: '/' });
  }
  res.clearCookie(CSRF_COOKIE, { httpOnly: false, sameSite: 'lax', secure, path: '/' });
}

export function getClientMeta(req: Request): { ipAddress: string; userAgent: string } {
  const forwarded = req.headers['x-forwarded-for'];
  const ipAddress = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.ip || 'unknown';
  const userAgent = String(req.headers['user-agent'] || 'Unknown client').slice(0, 200);
  return { ipAddress, userAgent };
}

export function createSession(
  user: AuthUser,
  options: { isAdminSession: boolean; mfaVerified: boolean; ipAddress: string; userAgent: string },
): { session: AuthSession; rawToken: string; maxAgeSeconds: number } {
  const config = getSystemSecurityConfig();
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const csrfToken = crypto.randomBytes(24).toString('base64url');
  const nowMs = Date.now();
  const ttlHours = options.isAdminSession ? Math.max(1, config.adminSessionTtlHours) : 12;
  const maxAgeSeconds = ttlHours * 3600;
  const session: AuthSession = {
    id: `sess_${crypto.randomUUID().slice(0, 10)}`,
    userId: user.id,
    role: user.role,
    isAdminSession: options.isAdminSession,
    tokenHash: hashSessionToken(rawToken),
    csrfToken,
    userAgent: options.userAgent,
    ipAddress: options.ipAddress,
    mfaVerified: options.mfaVerified,
    createdAt: new Date(nowMs).toISOString(),
    lastActivityAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + maxAgeSeconds * 1000).toISOString(),
    idleTimeoutMinutes: options.isAdminSession ? Math.max(5, config.adminIdleTimeoutMinutes) : 120,
    revokedAt: null,
    revokedBy: null,
  };
  const sessions = getAuthSessions();
  sessions.unshift(session);
  // Keep latest 500 sessions
  if (sessions.length > 500) sessions.length = 500;
  saveAuthSessions(sessions);
  return { session, rawToken, maxAgeSeconds };
}

export function validateSessionToken(rawToken: string): {
  session: AuthSession;
  user: AuthUser;
} | null {
  if (!rawToken) return null;
  const tokenHash = hashSessionToken(rawToken);
  const sessions = getAuthSessions();
  const idx = sessions.findIndex((s) => s.tokenHash === tokenHash);
  if (idx === -1) return null;
  const session = sessions[idx];
  if (session.revokedAt) return null;

  const now = Date.now();
  if (new Date(session.expiresAt).getTime() <= now) {
    sessions[idx] = { ...session, revokedAt: new Date(now).toISOString(), revokedBy: 'expired' };
    saveAuthSessions(sessions);
    return null;
  }

  const lastActiveMs = new Date(session.lastActivityAt).getTime();
  if (now - lastActiveMs > session.idleTimeoutMinutes * 60_000) {
    sessions[idx] = { ...session, revokedAt: new Date(now).toISOString(), revokedBy: 'idle_timeout' };
    saveAuthSessions(sessions);
    return null;
  }

  const user = getUsers().find((u) => u.id === session.userId);
  if (!user || user.status === 'suspended') return null;

  // Throttle session lastActivity updates to 1/min
  if (now - lastActiveMs > 60_000) {
    sessions[idx] = { ...session, lastActivityAt: new Date(now).toISOString() };
    saveAuthSessions(sessions);
  }
  return { session: sessions[idx], user };
}

export function revokeSessionById(sessionId: string, actorUserId: string): AuthSession | null {
  const sessions = getAuthSessions();
  const idx = sessions.findIndex((s) => s.id === sessionId);
  if (idx === -1) return null;
  sessions[idx] = {
    ...sessions[idx],
    revokedAt: new Date().toISOString(),
    revokedBy: actorUserId,
  };
  saveAuthSessions(sessions);
  return sessions[idx];
}

export function revokeAllSessionsForUser(userId: string, actorUserId: string): number {
  const sessions = getAuthSessions();
  const now = new Date().toISOString();
  let count = 0;
  for (let i = 0; i < sessions.length; i += 1) {
    if (sessions[i].userId === userId && !sessions[i].revokedAt) {
      sessions[i] = { ...sessions[i], revokedAt: now, revokedBy: actorUserId };
      count += 1;
    }
  }
  if (count > 0) saveAuthSessions(sessions);
  return count;
}

export function countActiveSuperAdmins(): number {
  return getUsers().filter(
    (u) =>
      !u.isDemo &&
      (u.role === 'super_admin' || u.role === 'admin') &&
      (u.status || 'active') === 'active',
  ).length;
}

export function hasRealSuperAdmin(): boolean {
  return getUsers().some(
    (u) =>
      !u.isDemo &&
      (u.role === 'super_admin' || u.role === 'admin') &&
      (u.status || 'active') === 'active',
  );
}

/**
 * Safe deployment-time bootstrap: if both ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD
 * are set via server environment variables AND no real Super Admin exists yet, create one once
 * with mustChangePassword=true without logging any password or secret.
 */
export function maybeAutoBootstrapSuperAdmin(): void {
  const config = getSystemSecurityConfig();
  if (config.bootstrapCompleted || hasRealSuperAdmin()) return;
  const email = (process.env.ADMIN_BOOTSTRAP_EMAIL || '').trim().toLowerCase();
  const initialPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD || '';
  if (!email || !initialPassword) return;
  const emailCheck = validateEmailAddress(email);
  const pwCheck = validateStrongAdminPassword(initialPassword);
  if (!emailCheck.valid || !pwCheck.valid) return;

  const users = getUsers();
  if (users.some((u) => u.email.toLowerCase() === email)) return;

  const now = new Date().toISOString();
  const adminUser: AuthUser = {
    id: `user_sa_${crypto.randomUUID().slice(0, 8)}`,
    email,
    displayName: 'Platform Super Administrator',
    role: 'super_admin',
    status: 'active',
    passwordHash: hashPassword(initialPassword),
    learnerId: '',
    isDemo: false,
    emailVerified: true,
    mustChangePassword: true,
    mfaEnabled: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    passwordChangedAt: now,
    createdAt: now,
  };
  users.push(adminUser);
  saveUsers(users);
  saveSystemSecurityConfig({
    ...config,
    bootstrapCompleted: true,
    bootstrapCompletedAt: now,
    updatedAt: now,
  });
  recordSecurityEvent({
    eventType: 'bootstrap_completed',
    severity: 'info',
    actorUserId: adminUser.id,
    actorEmail: adminUser.email,
    actorName: adminUser.displayName,
    details: 'Initial Super Administrator provisioned from server-side bootstrap environment variables.',
  });
}

export function getAdminBootstrapStatus(): {
  needsSetup: boolean;
  bootstrapCompleted: boolean;
  setupSecretConfigured: boolean;
} {
  const config = getSystemSecurityConfig();
  const hasAdmin = hasRealSuperAdmin();
  return {
    needsSetup: !config.bootstrapCompleted && !hasAdmin,
    bootstrapCompleted: config.bootstrapCompleted || hasAdmin,
    setupSecretConfigured: Boolean(process.env.ADMIN_BOOTSTRAP_SECRET && process.env.ADMIN_BOOTSTRAP_SECRET.length >= 12),
  };
}

export function setupInitialSuperAdmin(input: {
  bootstrapSecret: string;
  email: string;
  displayName: string;
  password: string;
  ipAddress: string;
  userAgent: string;
}): { user?: PublicUser; error?: string; status?: number } {
  const config = getSystemSecurityConfig();
  if (config.bootstrapCompleted || hasRealSuperAdmin()) {
    return { error: 'Initial administrator setup is already complete and disabled.', status: 403 };
  }
  const expectedSecret = process.env.ADMIN_BOOTSTRAP_SECRET || '';
  if (!expectedSecret || expectedSecret.length < 12) {
    return {
      error: 'Server-side ADMIN_BOOTSTRAP_SECRET is not configured. Set it in server environment variables to run first-time setup.',
      status: 403,
    };
  }
  const a = Buffer.from(input.bootstrapSecret || '');
  const b = Buffer.from(expectedSecret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    recordSecurityEvent({
      eventType: 'suspicious_activity',
      severity: 'critical',
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      details: 'Invalid bootstrap secret submitted during initial administrator setup attempt.',
    });
    return { error: 'Invalid bootstrap secret.', status: 403 };
  }

  const emailCheck = validateEmailAddress(input.email);
  if (!emailCheck.valid) return { error: emailCheck.error, status: 400 };
  const pwCheck = validateStrongAdminPassword(input.password);
  if (!pwCheck.valid) return { error: pwCheck.error, status: 400 };
  if (!input.displayName || input.displayName.trim().length < 2) {
    return { error: 'Display name must be at least 2 characters.', status: 400 };
  }

  const users = getUsers();
  if (users.some((u) => u.email.toLowerCase() === emailCheck.normalized)) {
    return { error: 'An account with this email already exists.', status: 409 };
  }

  const now = new Date().toISOString();
  const adminUser: AuthUser = {
    id: `user_sa_${crypto.randomUUID().slice(0, 8)}`,
    email: emailCheck.normalized,
    displayName: input.displayName.trim(),
    role: 'super_admin',
    status: 'active',
    passwordHash: hashPassword(input.password),
    learnerId: '',
    isDemo: false,
    emailVerified: true,
    mustChangePassword: true,
    mfaEnabled: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    passwordChangedAt: now,
    createdAt: now,
  };
  users.push(adminUser);
  saveUsers(users);
  saveSystemSecurityConfig({
    ...config,
    bootstrapCompleted: true,
    bootstrapCompletedAt: now,
    updatedAt: now,
  });
  recordSecurityEvent({
    eventType: 'bootstrap_completed',
    severity: 'info',
    actorUserId: adminUser.id,
    actorEmail: adminUser.email,
    actorName: adminUser.displayName,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    details: 'Initial Super Administrator created using server-side bootstrap secret.',
  });
  return { user: toPublicUser(adminUser) };
}

function checkRateLimit(key: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.firstAt > RATE_WINDOW_MS) {
    loginAttempts.set(key, { count: 0, firstAt: now, lastFailedAt: 0 });
    return { allowed: true };
  }
  if (entry.count >= MAX_REQUESTS_PER_WINDOW) {
    const retryAfterSec = Math.ceil((RATE_WINDOW_MS - (now - entry.firstAt)) / 1000);
    return { allowed: false, retryAfterSec: Math.max(1, retryAfterSec) };
  }
  return { allowed: true };
}

function bumpRateLimit(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key) || { count: 0, firstAt: now, lastFailedAt: now };
  loginAttempts.set(key, {
    ...entry,
    count: entry.count + 1,
    lastFailedAt: now,
  });
}

export function resetRateLimitsForTests(): void {
  loginAttempts.clear();
}

export function authenticateAdminPassword(input: {
  email: string;
  password: string;
  ipAddress: string;
  userAgent: string;
}): {
  user?: PublicUser;
  authUser?: AuthUser;
  mfaRequired?: boolean;
  mfaChallengeToken?: string;
  mfaSetupRequired?: boolean;
  mustChangePassword?: boolean;
  error?: string;
  status?: number;
} {
  const config = getSystemSecurityConfig();
  const emailCheck = validateEmailAddress(input.email);
  if (!emailCheck.valid) return { error: emailCheck.error, status: 400 };
  const email = emailCheck.normalized;
  const rlKey = `${email}|${input.ipAddress}`;
  const rl = checkRateLimit(rlKey);
  if (!rl.allowed) {
    recordSecurityEvent({
      eventType: 'suspicious_activity',
      severity: 'warning',
      actorEmail: email,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      details: `Admin login rate limit exceeded. Retry in ${rl.retryAfterSec}s.`,
    });
    return {
      error: `Too many failed attempts. Try again in ${rl.retryAfterSec} seconds.`,
      status: 429,
    };
  }

  const users = getUsers();
  const idx = users.findIndex((u) => u.email.toLowerCase() === email);
  const found = idx >= 0 ? users[idx] : undefined;

  if (!found || !isAdminRole(found.role) || found.isDemo) {
    bumpRateLimit(rlKey);
    recordSecurityEvent({
      eventType: 'admin_login_failed',
      severity: 'warning',
      actorEmail: email,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      details: 'Failed administrator sign-in attempt (invalid credentials or non-admin account).',
    });
    return { error: 'Invalid administrator email or password.', status: 401 };
  }

  if (found.status === 'suspended') {
    recordSecurityEvent({
      eventType: 'admin_login_failed',
      severity: 'warning',
      actorUserId: found.id,
      actorEmail: found.email,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      details: 'Suspended administrator account attempted sign-in.',
    });
    return { error: 'This administrator account is suspended.', status: 403 };
  }

  if (found.lockedUntil && new Date(found.lockedUntil).getTime() > Date.now()) {
    const remainingMin = Math.max(
      1,
      Math.ceil((new Date(found.lockedUntil).getTime() - Date.now()) / 60_000),
    );
    return {
      error: `Account temporarily locked due to repeated failed attempts. Try again in ${remainingMin} minute(s).`,
      status: 423,
    };
  }

  if (!verifyPassword(input.password, found.passwordHash)) {
    bumpRateLimit(rlKey);
    const nextAttempts = (found.failedLoginAttempts || 0) + 1;
    const locked = nextAttempts >= config.maxFailedAttempts;
    users[idx] = {
      ...found,
      failedLoginAttempts: nextAttempts,
      lockedUntil: locked ? new Date(Date.now() + config.lockoutMinutes * 60_000).toISOString() : null,
    };
    saveUsers(users);
    recordSecurityEvent({
      eventType: locked ? 'account_locked' : 'admin_login_failed',
      severity: locked ? 'critical' : 'warning',
      actorUserId: found.id,
      actorEmail: found.email,
      actorName: found.displayName,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      details: locked
        ? `Account locked for ${config.lockoutMinutes} minutes after ${nextAttempts} failed login attempts.`
        : `Failed administrator password attempt (${nextAttempts}/${config.maxFailedAttempts}).`,
    });
    return {
      error: locked
        ? `Account locked for ${config.lockoutMinutes} minutes due to repeated failed login attempts.`
        : 'Invalid administrator email or password.',
      status: locked ? 423 : 401,
    };
  }

  // Password verified — reset failure count
  const now = new Date().toISOString();
  users[idx] = {
    ...found,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginIp: input.ipAddress,
  };
  saveUsers(users);

  const mfaRequiredForRole =
    found.role === 'super_admin' || found.role === 'admin' || config.requireMfaForAllAdmins;

  if (found.mfaEnabled && found.mfaSecret) {
    const challengeToken = crypto.randomBytes(24).toString('base64url');
    mfaChallenges.set(challengeToken, {
      userId: found.id,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      expiresAt: Date.now() + 5 * 60_000,
    });
    return {
      mfaRequired: true,
      mfaChallengeToken: challengeToken,
      user: toPublicUser(users[idx]),
    };
  }

  // Successful password auth; mark mfaSetupRequired if policy expects MFA
  users[idx] = { ...users[idx], lastLoginAt: now, lastActiveAt: now };
  saveUsers(users);
  recordSecurityEvent({
    eventType: 'admin_login_success',
    severity: 'info',
    actorUserId: found.id,
    actorEmail: found.email,
    actorName: found.displayName,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    details: mfaRequiredForRole
      ? 'Administrator signed in (MFA setup required to complete full security policy).'
      : 'Administrator signed in.',
  });
  return {
    user: toPublicUser(users[idx]),
    authUser: users[idx],
    mfaSetupRequired: mfaRequiredForRole && !found.mfaEnabled,
    mustChangePassword: Boolean(found.mustChangePassword),
  };
}

export function verifyAdminMfaChallenge(input: {
  challengeToken: string;
  code: string;
  ipAddress: string;
  userAgent: string;
}): { user?: PublicUser; authUser?: AuthUser; usedRecoveryCode?: boolean; error?: string; status?: number } {
  const challenge = mfaChallenges.get(input.challengeToken);
  if (!challenge || Date.now() > challenge.expiresAt) {
    mfaChallenges.delete(input.challengeToken);
    return { error: 'MFA verification session expired. Please sign in again.', status: 401 };
  }

  const users = getUsers();
  const idx = users.findIndex((u) => u.id === challenge.userId);
  if (idx === -1) return { error: 'Account not found.', status: 401 };
  const user = users[idx];

  let ok = false;
  let usedRecoveryCode = false;
  if (user.mfaSecret && verifyTotpCode(user.mfaSecret, input.code)) {
    ok = true;
  } else if (Array.isArray(user.mfaRecoveryCodeHashes) && user.mfaRecoveryCodeHashes.length > 0) {
    const codeHash = hashRecoveryCode(input.code);
    const matchIdx = user.mfaRecoveryCodeHashes.indexOf(codeHash);
    if (matchIdx >= 0) {
      ok = true;
      usedRecoveryCode = true;
      const nextHashes = [...user.mfaRecoveryCodeHashes];
      nextHashes.splice(matchIdx, 1);
      users[idx] = { ...user, mfaRecoveryCodeHashes: nextHashes };
      saveUsers(users);
    }
  }

  if (!ok) {
    recordSecurityEvent({
      eventType: 'mfa_failed',
      severity: 'warning',
      actorUserId: user.id,
      actorEmail: user.email,
      actorName: user.displayName,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      details: 'Invalid MFA verification code or recovery code.',
    });
    return { error: 'Invalid verification code.', status: 401 };
  }

  mfaChallenges.delete(input.challengeToken);
  const now = new Date().toISOString();
  users[idx] = { ...users[idx], lastLoginAt: now, lastActiveAt: now, lastLoginIp: input.ipAddress };
  saveUsers(users);

  recordSecurityEvent({
    eventType: 'mfa_verified',
    severity: 'info',
    actorUserId: user.id,
    actorEmail: user.email,
    actorName: user.displayName,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    details: usedRecoveryCode
      ? 'MFA verified using a one-time backup recovery code.'
      : 'MFA verified using TOTP authenticator app.',
  });
  return { user: toPublicUser(users[idx]), authUser: users[idx], usedRecoveryCode };
}

export function startMfaEnrollment(userId: string): {
  secret?: string;
  otpAuthUri?: string;
  error?: string;
} {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return { error: 'Account not found.' };
  if (users[idx].isDemo) return { error: 'Demo accounts cannot enrol MFA.' };
  const secret = generateTotpSecret();
  users[idx] = { ...users[idx], mfaPendingSecret: secret };
  saveUsers(users);
  return {
    secret,
    otpAuthUri: buildOtpAuthUri(users[idx].email, secret),
  };
}

export function confirmMfaEnrollment(
  userId: string,
  code: string,
  ipAddress?: string,
): { recoveryCodes?: string[]; user?: PublicUser; error?: string } {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return { error: 'Account not found.' };
  const user = users[idx];
  if (!user.mfaPendingSecret) {
    return { error: 'Start MFA enrolment first to generate a secret.' };
  }
  if (!verifyTotpCode(user.mfaPendingSecret, code)) {
    return { error: 'Code does not match. Check your authenticator app time and try again.' };
  }
  const codes = generateRecoveryCodes(8);
  users[idx] = {
    ...user,
    mfaEnabled: true,
    mfaSecret: user.mfaPendingSecret,
    mfaPendingSecret: undefined,
    mfaRecoveryCodeHashes: codes.hashes,
  };
  saveUsers(users);
  recordSecurityEvent({
    eventType: 'mfa_enrolled',
    severity: 'info',
    actorUserId: user.id,
    actorEmail: user.email,
    actorName: user.displayName,
    ipAddress,
    details: 'TOTP multi-factor authentication enabled with 8 backup recovery codes.',
  });
  return { recoveryCodes: codes.plain, user: toPublicUser(users[idx]) };
}

export function verifyStepUpVerification(
  actorUserId: string,
  verification: { password?: string; mfaCode?: string; stepUpToken?: string },
): { valid: boolean; token?: string; error?: string } {
  if (verification.stepUpToken) {
    const grant = stepUpTokens.get(verification.stepUpToken);
    if (grant && grant.userId === actorUserId && Date.now() <= grant.expiresAt) {
      return { valid: true, token: verification.stepUpToken };
    }
  }
  const user = getUsers().find((u) => u.id === actorUserId);
  if (!user) return { valid: false, error: 'Account not found.' };
  // Demo admin has no password; allow explicit confirm phrase only on demo
  if (user.isDemo) {
    const tok = crypto.randomBytes(16).toString('base64url');
    stepUpTokens.set(tok, { userId: user.id, expiresAt: Date.now() + 5 * 60_000 });
    return { valid: true, token: tok };
  }

  let ok = false;
  if (verification.password && verifyPassword(verification.password, user.passwordHash)) {
    ok = true;
  } else if (verification.mfaCode && user.mfaSecret && verifyTotpCode(user.mfaSecret, verification.mfaCode)) {
    ok = true;
  }
  if (!ok) {
    recordSecurityEvent({
      eventType: 'step_up_failed',
      severity: 'warning',
      actorUserId: user.id,
      actorEmail: user.email,
      actorName: user.displayName,
      details: 'Failed additional verification for a sensitive administrator action.',
    });
    return {
      valid: false,
      error: 'Additional verification required. Enter your current password or 6-digit MFA code.',
    };
  }
  const tok = crypto.randomBytes(16).toString('base64url');
  stepUpTokens.set(tok, { userId: user.id, expiresAt: Date.now() + 5 * 60_000 });
  return { valid: true, token: tok };
}

export function createAdminAccount(
  actor: { id: string; displayName: string; role: UserRole },
  input: {
    email: string;
    displayName: string;
    role: UserRole;
    password: string;
    organisationId?: string;
    department?: string;
  },
): { user?: PublicUser; error?: string; status?: number } {
  if (actor.role !== 'super_admin' && actor.role !== 'admin') {
    return { error: 'Only Super Administrators can create administrator accounts.', status: 403 };
  }
  if (!isAdminRole(input.role)) {
    return { error: 'Select a valid administrator role.', status: 400 };
  }
  const emailCheck = validateEmailAddress(input.email);
  if (!emailCheck.valid) return { error: emailCheck.error, status: 400 };
  const pwCheck = validateStrongAdminPassword(input.password);
  if (!pwCheck.valid) return { error: pwCheck.error, status: 400 };

  const users = getUsers();
  if (users.some((u) => u.email.toLowerCase() === emailCheck.normalized)) {
    return { error: 'An account with this email address already exists.', status: 409 };
  }
  const now = new Date().toISOString();
  const created: AuthUser = {
    id: `user_adm_${crypto.randomUUID().slice(0, 8)}`,
    email: emailCheck.normalized,
    displayName: input.displayName.trim(),
    role: input.role,
    status: 'active',
    organisationId: input.organisationId || undefined,
    department: input.department || undefined,
    passwordHash: hashPassword(input.password),
    learnerId: '',
    isDemo: false,
    emailVerified: true,
    mustChangePassword: true,
    mfaEnabled: false,
    failedLoginAttempts: 0,
    passwordChangedAt: now,
    createdAt: now,
  };
  users.push(created);
  saveUsers(users);
  recordSecurityEvent({
    eventType: 'admin_created',
    severity: 'info',
    actorUserId: actor.id,
    actorName: actor.displayName,
    targetUserId: created.id,
    details: `Created administrator ${created.email} with role ${created.role}.`,
  });
  recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.displayName,
    actorRole: actor.role,
    action: 'Created Administrator Account',
    resourceType: 'user',
    resourceId: created.id,
    targetUserId: created.id,
    updatedValue: { email: created.email, role: created.role },
  });
  return { user: toPublicUser(created) };
}

export function changeAdminPasswordForcedOrNormal(
  userId: string,
  currentPassword: string,
  newPassword: string,
): { success?: boolean; user?: PublicUser; error?: string; status?: number } {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return { error: 'Account not found.', status: 404 };
  const user = users[idx];
  if (user.isDemo) return { error: 'Demo accounts cannot change passwords.', status: 400 };
  if (!verifyPassword(currentPassword, user.passwordHash)) {
    return { error: 'Current password is incorrect.', status: 401 };
  }
  const pwCheck = isAdminRole(user.role)
    ? validateStrongAdminPassword(newPassword)
    : { valid: newPassword.length >= 6, error: 'New password must be at least 6 characters long.' };
  if (!pwCheck.valid) return { error: pwCheck.error, status: 400 };

  const now = new Date().toISOString();
  users[idx] = {
    ...user,
    passwordHash: hashPassword(newPassword),
    mustChangePassword: false,
    passwordChangedAt: now,
  };
  saveUsers(users);
  recordSecurityEvent({
    eventType: 'password_changed',
    severity: 'info',
    actorUserId: user.id,
    actorEmail: user.email,
    actorName: user.displayName,
    details: 'Password updated successfully.',
  });
  return { success: true, user: toPublicUser(users[idx]) };
}

export function getSecurityCentreData() {
  const users = getUsers();
  const admins = users
    .filter((u) => isAdminRole(u.role))
    .map((u) => ({
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      role: u.role,
      status: u.status || 'active',
      isDemo: u.isDemo,
      mfaEnabled: Boolean(u.mfaEnabled),
      recoveryCodesRemaining: u.mfaRecoveryCodeHashes?.length || 0,
      mustChangePassword: Boolean(u.mustChangePassword),
      failedLoginAttempts: u.failedLoginAttempts || 0,
      lockedUntil: u.lockedUntil || null,
      lastLoginAt: u.lastLoginAt || null,
      lastLoginIp: u.lastLoginIp || null,
      passwordChangedAt: u.passwordChangedAt || null,
    }));

  const userMap = new Map(users.map((u) => [u.id, u]));
  const activeSessions = getAuthSessions()
    .filter((s) => !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now())
    .map((s) => ({
      id: s.id,
      userId: s.userId,
      userEmail: userMap.get(s.userId)?.email || 'unknown',
      userName: userMap.get(s.userId)?.displayName || 'Unknown',
      role: s.role,
      isAdminSession: s.isAdminSession,
      mfaVerified: s.mfaVerified,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      createdAt: s.createdAt,
      lastActivityAt: s.lastActivityAt,
      expiresAt: s.expiresAt,
    }));

  const events = getSecurityEvents();
  const recentLogins = events.filter((e) => e.eventType === 'admin_login_success').slice(0, 30);
  const failedAttempts = events
    .filter((e) => e.eventType === 'admin_login_failed' || e.eventType === 'account_locked' || e.eventType === 'mfa_failed')
    .slice(0, 30);
  const alerts = events.filter((e) => e.severity === 'critical' || e.severity === 'warning').slice(0, 40);
  const auditLogs = getAuditLogs().slice(0, 50);

  return {
    config: getSystemSecurityConfig(),
    admins,
    activeSessions,
    recentLogins,
    failedAttempts,
    alerts,
    events: events.slice(0, 120),
    auditLogs,
  };
}

export function updateSecurityPolicy(
  actor: { id: string; displayName: string; role: UserRole },
  patch: Partial<SystemSecurityConfig>,
): SystemSecurityConfig {
  const prev = getSystemSecurityConfig();
  const next: SystemSecurityConfig = {
    ...prev,
    requireMfaForAllAdmins:
      typeof patch.requireMfaForAllAdmins === 'boolean'
        ? patch.requireMfaForAllAdmins
        : prev.requireMfaForAllAdmins,
    adminIdleTimeoutMinutes:
      typeof patch.adminIdleTimeoutMinutes === 'number'
        ? Math.min(240, Math.max(5, Math.round(patch.adminIdleTimeoutMinutes)))
        : prev.adminIdleTimeoutMinutes,
    adminSessionTtlHours:
      typeof patch.adminSessionTtlHours === 'number'
        ? Math.min(72, Math.max(1, Math.round(patch.adminSessionTtlHours)))
        : prev.adminSessionTtlHours,
    maxFailedAttempts:
      typeof patch.maxFailedAttempts === 'number'
        ? Math.min(20, Math.max(3, Math.round(patch.maxFailedAttempts)))
        : prev.maxFailedAttempts,
    lockoutMinutes:
      typeof patch.lockoutMinutes === 'number'
        ? Math.min(1440, Math.max(1, Math.round(patch.lockoutMinutes)))
        : prev.lockoutMinutes,
    updatedAt: new Date().toISOString(),
  };
  saveSystemSecurityConfig(next);
  recordSecurityEvent({
    eventType: 'security_policy_updated',
    severity: 'warning',
    actorUserId: actor.id,
    actorName: actor.displayName,
    details: 'Platform security policy updated.',
  });
  recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.displayName,
    actorRole: actor.role,
    action: 'Updated Security Policy',
    resourceType: 'settings',
    resourceId: 'system_security',
    previousValue: prev,
    updatedValue: next,
  });
  return next;
}
