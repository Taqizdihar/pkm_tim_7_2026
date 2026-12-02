import type {RecurrenceRule} from './recurrence.js';

export type CareMode = 'inherit' | 'custom' | 'paused';

export interface DefinitionRule extends RecurrenceRule {
  label: string;
  taskKind: 'direct' | 'check';
  time: string;
  graceMinutes: number;
  priority: 'routine' | 'important' | 'essential';
  reasonCode?: string | null;
  instructions?: string;
}

export interface EffectiveDefinition extends DefinitionRule {
  key: string;
  cultivationId: string;
  speciesCareActionId: string;
  source: 'recommended' | 'default' | 'custom';
  profileVersion?: number;
  templateId?: string;
  scheduleId?: string;
  timezone: string;
  isConfirmed: boolean;
}

export function actionMode(
  explicit: CareMode | undefined, custom: {enabled: boolean}[],
): CareMode {
  return explicit ?? (custom.some(s=>s.enabled) ? 'custom' : custom.length ? 'paused' : 'inherit');
}

export function resolveEffectiveSchedules(
  actions: {id: string; mode: CareMode}[],
  defaults: EffectiveDefinition[],
  custom: EffectiveDefinition[],
): EffectiveDefinition[] {
  const modes = new Map(actions.map(a=>[a.id,a.mode]));
  const candidates = [
    ...defaults.filter(d=>modes.get(d.speciesCareActionId)==='inherit'),
    ...custom.filter(d=>modes.get(d.speciesCareActionId)==='custom'),
  ];
  const seen = new Set<string>();
  return candidates.filter(d=>{
    const signature = JSON.stringify([d.speciesCareActionId,d.taskKind,d.time,d.timezone,d.recurrence,
      d.weekdaysMask??null,d.intervalDays??null,d.effectiveFrom??null]);
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  }).sort((a,b)=>a.time.localeCompare(b.time)||a.key.localeCompare(b.key));
}
