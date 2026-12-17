import type { Role } from '@/auth/AuthProvider';

import { canHaveReport, type EventType } from './types';

export type EventAction = 'edit' | 'writeReport' | 'uploadMinutes';

/**
 * The organizer's buttons on an event page. Attendance is handled in WhatsApp, so there is nothing
 * to sign up to or answer. An admin counts as organizer (like public.is_event_organizer), so callers
 * may pass isOrganizer = (created_by === me) only.
 */
export function availableActions(input: { type: EventType; role: Role; isOrganizer: boolean; past: boolean }): EventAction[] {
  const { type, role, past } = input;
  if (!input.isOrganizer && role !== 'admin') return [];
  const actions: EventAction[] = ['edit'];
  if (past && canHaveReport(type)) actions.push('writeReport');
  if (past && type === 'meeting') actions.push('uploadMinutes');
  return actions;
}
