import type {PetType} from '../../../types/index.ts';
import type {PetConditionReason,PetConditionStatus} from '../../../api/careConditionTypes.ts';

export type PetExpressionId = 'normal' | 'needs-care' | 'petting' | 'care-success' | 'inspection-success' | 'inspection-concern' | 'condition-reason' | 'resting' | 'unknown';
export type PetInteraction = 'petting' | 'care-success';

export interface PetExpressionContext {
  speciesSlug: string;
  category: PetType;
  visualState?: string;
  conditionReasons?: readonly string[];
  reasons?:readonly PetConditionReason[];
  authoritativeStatus?:PetConditionStatus;
}

export const expressionRegistry: Record<PetExpressionId, {
  priority: number;
  durationMs: number;
  emoji: Record<PetType, string>;
}> = {
  normal: {priority: 0, durationMs: 2600, emoji: {tunas: '🌱✨', koki: '🐟❤️', kuning: '🐔❤️', ternak:'✨❤️'}},
  'needs-care': {priority: 1, durationMs: 3600, emoji: {tunas: '🌱❗', koki: '😟❗', kuning: '😟❗', ternak:'😟❗'}},
  petting: {priority: 2, durationMs: 2000, emoji: {tunas: '🌿❤️', koki: '😊❤️', kuning: '🥰❤️', ternak:'🥰❤️'}},
  'care-success': {priority: 4, durationMs: 2800, emoji: {tunas: '🌱✨', koki: '🐟✨', kuning: '😄✨', ternak:'😄✨'}},
  'inspection-success': {priority: 3, durationMs: 2600, emoji: {tunas:'✅✨',koki:'✅✨',kuning:'✅✨',ternak:'✅✨'}},
  'inspection-concern': {priority: 3, durationMs: 3000, emoji: {tunas:'🔍❗',koki:'🔍❗',kuning:'🔍❗',ternak:'🔍❗'}},
  'condition-reason': {priority: 1, durationMs: 3400, emoji: {tunas:'🌱❔',koki:'🐟❔',kuning:'🐔❔',ternak:'🔍❔'}},
  resting: {priority: 0, durationMs: 2600, emoji: {tunas: '🌙', koki: '💤', kuning: '😴', ternak:'😴'}},
  unknown: {priority: 0, durationMs: 2600, emoji: {tunas: '❔', koki: '❔', kuning: '❔', ternak:'❔'}},
};

export function resolvePetExpression(context: PetExpressionContext, interaction?: PetInteraction): PetExpressionId {
  if (interaction) return interaction;
  if (context.authoritativeStatus==='unknown') return 'unknown';
  if (['sick', 'wilted', 'needs-care', 'needsCare'].includes(context.visualState || '')) return 'needs-care';
  if (['resting', 'rest', 'sleeping'].includes(context.visualState || '')) return 'resting';
  if (context.visualState === 'normal') return 'normal';
  return 'unknown';
}

export function reasonEmoji(reason:PetConditionReason,category:PetType) {
  if(reason.kind==='concern')return '🔍❗';
  if(reason.taskKind==='direct'){
    if(reason.code==='food-needed')return reason.kind==='overdue'?'😟🍽️':'🍽️';
    return reason.kind==='overdue'?expressionRegistry['needs-care'].emoji[category]:'⏰';
  }
  switch(reason.code) {
    case 'food-needed':return '🍽️❔';
    case 'water-check':return category==='tunas'?'🌱💧':'💧❔';
    case 'nutrient-check':return '🌱🔍';
    case 'light-check':return '☀️❔';
    case 'water-quality-check':return '💧🔍';
    case 'cleanliness-check':return '🧹🔍';
    default:return expressionRegistry['condition-reason'].emoji[category];
  }
}

export function petConditionLabel(visualState?: string): string {
  if (['sick', 'wilted', 'needs-care', 'needsCare'].includes(visualState || '')) return 'Perlu dirawat';
  if (visualState === 'normal') return 'Terawat';
  if (['resting', 'rest', 'sleeping'].includes(visualState || '')) return 'Beristirahat';
  return 'Kondisi belum diketahui';
}

export function acceptsExpression(current: PetExpressionId | undefined, incoming: PetExpressionId): boolean {
  return !current || expressionRegistry[incoming].priority >= expressionRegistry[current].priority;
}

export function ambientExpressionDelay(random = Math.random()): number {
  return 18000 + Math.round(Math.max(0, Math.min(1, random)) * 10000);
}
