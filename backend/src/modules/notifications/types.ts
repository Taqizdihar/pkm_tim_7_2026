import type {CarePriority} from '../care-condition/condition-types.js';

export type NotificationSchemaStatus = 'ready'|'absent'|'incompatible';
export const notificationFilters=['all','unread','active'] as const;
export type NotificationFilter = typeof notificationFilters[number];
export type NotificationKind = 'care_due'|'care_overdue'|'care_concern';
export type ResolutionReason = 'completed'|'superseded'|'cancelled'|'no_longer_actionable'|'concern_resolved';

export interface NotificationCandidate {
  occurrenceId: string;
  kind: NotificationKind;
  priority: CarePriority;
  title: string;
  body: string;
  triggeredAt: string;
}

export interface NotificationSummary {
  status: NotificationSchemaStatus;
  unreadCount: number;
  remindersEnabled: boolean;
}

export interface MemberNotification extends NotificationCandidate {
  id: string;
  cultivationId: string;
  petName: string;
  createdAt: string;
  readAt?: string;
  dismissedAt?: string;
  resolvedAt?: string;
  resolutionReason?: ResolutionReason;
  actionable: boolean;
  target: {type:'care-occurrence'; occurrenceId:string; cultivationId:string; localDate:string};
}
