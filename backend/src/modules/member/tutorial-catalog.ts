export const TUTORIAL_CONTENT_VERSION = '11c-v1';
export const TUTORIAL_WRITABLE_VERSIONS = ['9f-v1', '9g-v1', TUTORIAL_CONTENT_VERSION] as const;

const cultivationSteps = [
  'cultivation.open', 'cultivation.library', 'cultivation.select', 'cultivation.intro',
  'cultivation.play', 'cultivation.pause', 'cultivation.replay', 'cultivation.instructions',
  'cultivation.next', 'cultivation.progress', 'cultivation.finish', 'cultivation.complete',
  'cultivation.actions', 'cultivation.back', 'cultivation.home', 'cultivation.return',
] as const;
const petManagementSteps = [
  'pet.manage-active', 'pet.edit', 'pet.edit-fields', 'pet.archive', 'pet.archive-review',
  'pet.archived', 'pet.archived-item', 'pet.restore', 'pet.archive-empty',
] as const;
const journalSteps = ['journal.open', 'journal.records', 'journey.open', 'journey.rank', 'journey.points'] as const;
const profileSteps = ['profile.edit', 'profile.edit-fields', 'profile.avatar', 'profile.password'] as const;

export const TUTORIAL_CHAPTER_STEPS = {
  intro: [
    'welcome', 'pet.focus', 'pet.empty', 'pet.unavailable', 'pet.info', 'pet.condition', 'care.record',
    'pet.library', 'pet.add', 'pet.category', 'pet.species', 'pet.name', 'pet.mode', 'pet.save',
    'cultivation.discovery', 'schedule.open', 'schedule.week', 'schedule.empty', 'schedule.progress', 'schedule.add',
    'notifications.open', 'notifications.inbox', 'weather.location', 'chat.question', 'profile.guide',
  ],
  introduction: [
    'welcome', 'pet.focus', 'pet.empty', 'pet.unavailable', 'pet.categories', 'pet.pick', 'pet.reaction', 'pet.info',
    'pet.condition', 'home.return',
  ],
  'pet-management': [
    'pet.unavailable', 'pet.library', 'pet.add', 'pet.category', 'pet.species', 'pet.preview', 'pet.name',
    'pet.mode', 'pet.quantity', 'pet.save', ...petManagementSteps,
  ],
  'pet-care': [
    'care.home-condition', 'care.record', 'care.empty', 'care.actions', 'care.confirmation', 'pet.condition', 'care.summary',
    'care.reasons', 'care.next', 'care.adherence', 'care.bulk', 'care.bulk-selection', 'care.bulk-confirmation',
    ...journalSteps,
  ],
  'cultivation-tutorial': cultivationSteps,
  'care-planning': [
    'plan.open', 'plan.unavailable', 'plan.recommended', 'plan.accept', 'plan.custom', 'plan.schedule',
    'plan.recurrence', 'plan.weekdays', 'plan.interval', 'plan.timezone', 'plan.grace', 'plan.save',
  ],
  schedule: [
    'schedule.open', 'schedule.empty', 'schedule.week', 'schedule.previous-week', 'schedule.month', 'schedule.calendar',
    'schedule.choose-date', 'schedule.today', 'schedule.progress', 'schedule.filter', 'schedule.activity-filter', 'schedule.timeline',
    'schedule.complete', 'schedule.manage', 'schedule.add', 'plan.recurrence',
  ],
  notifications: [
    'notifications.open', 'notifications.inbox', 'notifications.filter', 'notifications.unread',
    'notifications.activity', 'notifications.read-all', 'profile.reminders',
  ],
  weather: [
    'weather.open', 'weather.location', 'weather.picker', 'weather.device', 'weather.search',
    'weather.current', 'weather.hourly', 'weather.daily', 'weather.advisory', 'weather.source', 'schedule.weather',
  ],
  consultation: [
    'chat.open', 'chat.question', 'chat.photo', 'chat.photo-options', 'chat.weather',
    'chat.send', 'chat.new', 'chat.history', 'chat.history-page',
  ],
  profile: [
    'profile.open', 'profile.text', 'profile.sound', 'profile.reminders', 'profile.location',
    'profile.timezone', 'profile.sky', ...profileSteps, 'profile.guide',
  ],
  'app-installation': [
    'install.entry', 'install.icon', 'install.instructions', 'install.action', 'install.offline',
  ],
  'device-notifications': [
    'push.master', 'push.status', 'push.permission', 'push.manage', 'push.devices',
    'push.preview', 'push.open', 'push.deactivate',
  ],
} as const;

export type TutorialChapterId = keyof typeof TUTORIAL_CHAPTER_STEPS;
export type TutorialStepId = typeof TUTORIAL_CHAPTER_STEPS[TutorialChapterId][number];

const currentOnlyStepIds = new Set<string>([
  'cultivation.discovery', ...cultivationSteps, ...petManagementSteps, ...journalSteps, ...profileSteps,
]);

export function supportsTutorialStep(
  version: (typeof TUTORIAL_WRITABLE_VERSIONS)[number], chapter: TutorialChapterId, stepId: string,
) {
  if (version === '9f-v1' && (chapter === 'app-installation' || chapter === 'device-notifications')) return false;
  if (version !== TUTORIAL_CONTENT_VERSION && currentOnlyStepIds.has(stepId)) return false;
  const steps: readonly string[] = TUTORIAL_CHAPTER_STEPS[chapter];
  return steps.includes(stepId);
}
