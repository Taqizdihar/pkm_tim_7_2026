export const TUTORIAL_TARGETS = [
  'home.header', 'home.notifications', 'home.sound', 'home.profile',
  'home.category-navigation', 'home.focused-pet', 'home.pet-interaction',
  'home.pet-information', 'home.select-pet', 'home.my-pets', 'home.bulk-care',
  'home.care', 'home.photo-condition', 'home.schedule', 'home.today-agenda',
  'home.cultivation-guide', 'home.care-journal', 'home.consultation-history',
  'home.weather', 'home.add-pet-empty-state', 'home.pet-unavailable', 'home.tutorial',
  'pet-list.add-pet', 'pet-list.pet-item',
  'add-pet.category', 'add-pet.species', 'add-pet.preview', 'add-pet.name',
  'add-pet.representation', 'add-pet.quantity', 'add-pet.submit',
  'pet-detail.condition', 'pet-detail.care', 'pet-detail.animation-control',
  'pet-detail.care-plan', 'pet-detail.recommended-plan', 'pet-detail.accept-plan', 'pet-detail.custom-plan',
  'schedule.add', 'schedule.pet-filter', 'schedule.status-filter', 'schedule.activity-list',
  'schedule.source-filter', 'schedule.recurrence', 'schedule.weekdays', 'schedule.interval',
  'schedule.timezone', 'schedule.grace-period', 'schedule.submit', 'profile.cultivation-timezone',
  'home.pet-condition', 'home.condition-reason',
  'pet-detail.condition-summary', 'pet-detail.condition-reasons', 'pet-detail.next-care', 'pet-detail.adherence',
  'care.complete-occurrence', 'care.inspection-outcome', 'care.performed-time', 'care.confirmation',
  'care.action-list', 'care.bulk-selection', 'care.bulk-confirmation',
  'schedule.occurrence-list', 'schedule.occurrence-complete', 'schedule.manage-definitions', 'journal.inspection-records',
  'schedule.month-navigation', 'schedule.previous-week', 'schedule.next-week', 'schedule.week-strip',
  'schedule.today', 'schedule.month-calendar', 'schedule.calendar-picker', 'schedule.tutorial-date', 'schedule.selected-date', 'schedule.progress',
  'schedule.activity-filter', 'schedule.timeline', 'schedule.occurrence',
  'notifications.bell', 'notifications.inbox', 'notifications.filter', 'notifications.unread',
  'notifications.mark-all-read', 'notifications.item', 'notifications.open-activity', 'profile.in-app-reminders',
  'navigation.home', 'navigation.schedule', 'navigation.tanya-tani', 'navigation.profile',
  'home.weather-summary', 'weather.page', 'weather.location', 'weather.change-location',
  'weather.current', 'weather.advisory', 'weather.hourly', 'weather.daily', 'weather.refresh', 'weather.source',
  'location.device', 'location.search', 'location.results', 'location.confirm', 'location.remove',
  'profile.weather-location', 'profile.weather-sky-mode', 'profile.text-size', 'profile.sound', 'profile.tutorial',
  'schedule.weather-summary', 'schedule.weather-advisory',
  'chat.weather-context', 'chat.question-input', 'chat.photo', 'chat.photo-options', 'chat.send',
  'chat.history', 'chat.history-page', 'chat.new',
  'tutorial.start', 'tutorial.chapter-list', 'tutorial.previous', 'tutorial.next',
  'tutorial.skip', 'tutorial.exit', 'tutorial.progress', 'tutorial.finish',
] as const;

export type TutorialTarget = typeof TUTORIAL_TARGETS[number];

export function tutorialTargetSelector(target: TutorialTarget): string {
  return `[data-tour="${target}"]`;
}
