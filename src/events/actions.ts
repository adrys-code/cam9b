import type { Role } from '@/auth/AuthProvider';

import { canHaveReport, isOuting, type EventType, type ParticipantStatus } from './types';

export type EventAction =
  | 'join'
  | 'leave'
  | 'going'
  | 'notGoing'
  | 'login'
  | 'becomeMember'
  | 'manage'
  | 'edit'
  | 'writeReport'
  | 'uploadMinutes';

/**
 * Buttons to show on an event page. Mirrors the rules in the database functions
 * (join_outing, rsvp, leave_event): the database still has the last word.
 * An admin counts as organizer (like public.is_event_organizer), so callers may pass
 * isOrganizer = (created_by === me) only.
 */
export function availableActions(input: {
  type: EventType;
  isPublic: boolean;
  role: Role;
  myStatus: ParticipantStatus | null;
  isOrganizer: boolean;
  past: boolean;
}): EventAction[] {
  const { type, isPublic, role, myStatus, past } = input;
  const organizer = input.isOrganizer || role === 'admin';
  const isMember = role === 'member' || role === 'admin';
  const actions: EventAction[] = [];

  if (!past) {
    if (role === 'anon') {
      actions.push('login');
    } else if (isOuting(type)) {
      // A private outing, or an official one that is not public, is for members only.
      if ((type === 'private_outing' || !isPublic) && !isMember) actions.push('becomeMember');
      else if (myStatus === null) actions.push('join');
      // A rejected participant can neither join again nor leave (leave_event keeps the rejection).
      else if (myStatus === 'pending' || myStatus === 'accepted') actions.push('leave');
    } else if (!isMember && (type === 'meeting' || !isPublic)) {
      // Only members attend meetings; a public event is open to anyone signed in.
      actions.push('becomeMember');
    } else {
      if (myStatus !== 'going') actions.push('going');
      if (myStatus !== 'not_going') actions.push('notGoing');
    }
  }

  if (organizer) {
    actions.push('manage', 'edit');
    if (past && canHaveReport(type)) actions.push('writeReport');
    if (past && type === 'meeting') actions.push('uploadMinutes');
  }
  return actions;
}
