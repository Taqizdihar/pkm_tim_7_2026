export interface NotificationSummary {
  status:'absent'|'incompatible'|'ready';
  unreadCount:number;
  remindersEnabled:boolean;
}

export type NotificationFilter='all'|'unread'|'active';

export interface MemberNotification {
  id:string;
  occurrenceId:string;
  cultivationId:string;
  petName:string;
  kind:'care_due'|'care_overdue'|'care_concern';
  priority:'routine'|'important'|'essential';
  title:string;
  body:string;
  triggeredAt:string;
  createdAt:string;
  readAt?:string;
  dismissedAt?:string;
  resolvedAt?:string;
  resolutionReason?:'completed'|'superseded'|'cancelled'|'no_longer_actionable'|'concern_resolved';
  actionable:boolean;
  target:{type:'care-occurrence';occurrenceId:string;cultivationId:string;localDate:string};
}

export interface NotificationPage extends NotificationSummary {
  items:MemberNotification[];
  nextCursor?:string;
}
