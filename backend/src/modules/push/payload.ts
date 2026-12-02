import {createHash} from 'node:crypto';
import type {NotificationKind} from '../notifications/types.js';

export type PushPayload =
  | {version:1;type:'care-reminder';notificationId:string;kind:NotificationKind}
  | {version:1;type:'test'};

export function carePushPayload(notificationId:string,kind:NotificationKind):PushPayload {
  return {version:1,type:'care-reminder',notificationId,kind};
}

export function pushTopic(deliveryId:string): string {
  return createHash('sha256').update('dewi-sri-care:'+deliveryId).digest('base64url').slice(0,32);
}
