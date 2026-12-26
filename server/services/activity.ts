import crypto from 'node:crypto';
import { getActivityLogs, saveActivityLogs } from '../store.ts';
import type { ActivityLogEntry, UserRole } from '../types.ts';

export function logActivity(input: {
  userId: string;
  actorName: string;
  role: UserRole;
  action: string;
  details: string;
  eventType?: string;
  targetUserId?: string;
  metadata?: Record<string, unknown>;
}): ActivityLogEntry {
  const logs = getActivityLogs();
  const entry: ActivityLogEntry = {
    id: `act_${crypto.randomUUID().slice(0, 8)}`,
    userId: input.userId,
    actorName: input.actorName,
    role: input.role,
    action: input.action,
    details: input.details,
    eventType: input.eventType,
    targetUserId: input.targetUserId,
    metadata: input.metadata,
    timestamp: new Date().toISOString(),
    readByUserIds: [],
  };
  logs.unshift(entry);
  // Retain full history (cap safely at 5000 records to prevent runaway file growth)
  saveActivityLogs(logs.slice(0, 5000));
  return entry;
}

export function getActivitiesForUser(userId: string, role: UserRole): ActivityLogEntry[] {
  const logs = getActivityLogs();
  if (
    role === 'admin' ||
    role === 'super_admin' ||
    role === 'platform_admin' ||
    role === 'assessment_manager' ||
    role === 'professor' ||
    role === 'instructor' ||
    role === 'org_admin'
  ) {
    return logs;
  }
  return logs.filter(
    (l) => l.userId === userId || l.targetUserId === userId || l.userId === 'user_demo_1',
  );
}

export function markActivityRead(activityId: string, userId: string): ActivityLogEntry[] {
  const logs = getActivityLogs();
  const updated = logs.map((l) => {
    if (l.id !== activityId) return l;
    const readers = new Set(l.readByUserIds || []);
    readers.add(userId);
    return { ...l, readByUserIds: [...readers] };
  });
  saveActivityLogs(updated);
  return updated;
}

export function markAllActivitiesRead(userId: string): void {
  const logs = getActivityLogs();
  const updated = logs.map((l) => {
    const readers = new Set(l.readByUserIds || []);
    readers.add(userId);
    return { ...l, readByUserIds: [...readers] };
  });
  saveActivityLogs(updated);
}
