import assert from 'node:assert/strict';
import test from 'node:test';
import { TUTORIAL_CHAPTER_STEPS } from '../../backend/src/modules/member/tutorial-catalog.js';
import { TUTORIAL_CHAPTERS, tutorialSteps, type TutorialAvailability } from '../features/tutorial/tutorialRegistry.ts';
import { tutorialActionScene } from '../features/tutorial/tutorialScene.ts';

const emptyAccount: TutorialAvailability = {
  hasPet: false, hasCare: false, hasBulk: false, hasPlan: false, multiCategory: false, multiPet: false,
  agendaReady: true, conditionReady: true, scheduleEditorReady: false, planningReady: true,
};
const establishedAccount: TutorialAvailability = {
  hasPet: true, hasCare: true, hasBulk: true, hasPlan: true, multiCategory: true, multiPet: true,
  agendaReady: true, conditionReady: true, scheduleEditorReady: true, planningReady: true,
};

test('the introductory tour covers a real empty account without requiring creation of a Pet', () => {
  const steps = tutorialSteps('intro', emptyAccount);
  assert.equal(steps.length, 17);
  assert.ok(steps.some(step => step.target === 'home.add-pet-empty-state'));
  assert.ok(steps.some(step => step.target === 'schedule.progress'));
  assert.ok(steps.some(step => step.id === 'cultivation.discovery' && !step.interaction));
  assert.ok(steps.some(step => step.target === 'add-pet.submit' && !step.interaction));
  assert.ok(steps.every(step => !['detail', 'care', 'schedule-editor'].includes(step.panel ?? '')));
});

test('the introductory tour on an established account covers real condition and care', () => {
  const steps = tutorialSteps('intro', establishedAccount);
  assert.equal(steps.length, 16);
  assert.ok(steps.some(step => step.target === 'pet-detail.condition'));
  assert.ok(steps.some(step => step.target === 'home.care' && !step.interaction));
  assert.ok(!steps.some(step => step.target === 'home.add-pet-empty-state'));
});

test('chapters explain missing features without opening panels that require unavailable data', () => {
  const legacy = { ...emptyAccount, petManagementReady: false, agendaReady: false, conditionReady: false, planningReady: false };
  assert.deepEqual(tutorialSteps('pet-management', legacy).map(step => step.id), ['pet.unavailable']);
  assert.ok(tutorialSteps('intro', legacy).every(step => !step.target?.startsWith('add-pet.')));
  assert.deepEqual(tutorialSteps('pet-care', legacy).map(step => step.id),
    ['care.empty','journal.open','journal.records','journey.open','journey.rank','journey.points']);
  assert.deepEqual(tutorialSteps('care-planning', legacy).map(step => step.id), ['plan.unavailable']);
  const schedule = tutorialSteps('schedule', legacy);
  assert.ok(schedule.some(step => step.id === 'schedule.empty'));
  assert.ok(schedule.every(step => !step.panel));
  const singleCategory = tutorialSteps('introduction', { ...establishedAccount, multiCategory: false, multiPet: false });
  assert.ok(!singleCategory.some(step => step.id === 'pet.categories' || step.id === 'pet.pick'));
});

test('chapter IDs match persistence and each safe action leads to the next tutorial context', () => {
  assert.deepEqual(TUTORIAL_CHAPTERS.map(chapter => chapter.id), Object.keys(TUTORIAL_CHAPTER_STEPS));
  for (const chapter of TUTORIAL_CHAPTERS) {
    const catalog: readonly string[] = TUTORIAL_CHAPTER_STEPS[chapter.id];
    assert.equal(new Set(catalog).size, catalog.length, chapter.id);
    for (const state of [emptyAccount, establishedAccount, {...establishedAccount, hasArchivedPet:true},
      { ...emptyAccount, agendaReady: false, petManagementReady: false }]) {
      const steps = tutorialSteps(chapter.id, state);
      assert.ok(steps.length > 0, chapter.id);
      steps.forEach((step, index) => {
        assert.ok(catalog.includes(step.id), step.id);
        assert.equal(step.chapterId, chapter.id, step.id);
        if (!step.interaction) return;
        assert.equal(step.interaction.target, step.target, step.id);
        const destination = tutorialActionScene(step.interaction.action, step, 0);
        assert.equal(steps[index + 1]?.screen, destination.screen, step.id);
        assert.equal(steps[index + 1]?.panel, destination.panel, step.id);
        if (destination.archivedList) assert.ok(steps[index + 1]?.archivedList, step.id);
        if (destination.cultivationView) assert.equal(steps[index + 1]?.cultivationView, destination.cultivationView, step.id);
      });
    }
  }
});

test('the cultivation tour is optional and follows a local playback and completion sequence', () => {
  const steps = tutorialSteps('cultivation-tutorial', emptyAccount);
  assert.deepEqual(steps.flatMap(step => step.cultivationView ?? []),
    ['library','library','intro','intro','playing','paused','replaying','replaying','second','last','complete','complete','complete','library']);
  assert.equal(steps.at(-1)?.screen,'beranda');
});
