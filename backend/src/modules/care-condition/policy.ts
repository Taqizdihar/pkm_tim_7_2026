export const DAY_MS = 86_400_000;
export const MINUTE_MS = 60_000;
export const ADHERENCE_WINDOW_DAYS = 14;
export const CURRENT_LOOKBACK_DAYS = 14;
export const RETROSPECTIVE_DAYS = 30;
export const FUTURE_HORIZON_DAYS = 7;
export const MAX_AGENDA_DAYS = 31;
export const EARLY_MATCH_MINUTES = 30;
export const POLICY_VERSION = '9c-v1';
export const PRIORITY_WEIGHT = {routine:1, important:2, essential:3} as const;
export const ATTENTION_DOMAIN_THRESHOLD = 2;
export type ConditionClock = Date | (()=>Date);
export const resolveClock = (clock?: ConditionClock) => typeof clock==='function'?clock():clock??new Date();

// DATETIME values are explicitly selected as strings before converting to UTC here.
export const sqlUtc = (value: Date) => value.toISOString().slice(0,23).replace('T',' ');
export const parseUtc = (value: string) => new Date(value.replace(' ','T').replace(/Z?$/,'Z'));
