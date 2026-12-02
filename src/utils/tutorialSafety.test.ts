import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activateTutorialMutationGuard, clearMemberMemory, isTutorialMutationGuardActive, memberApi, MemberApiError, uploadDataImage,
} from '../api/memberApi.ts';

function blocked(error: unknown) {
  return error instanceof MemberApiError && error.code === 'TUTORIAL_MUTATION_BLOCKED';
}

test('learning only allows audited reads, location search, progress, and logout', async context => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => new Response('{"success":true,"data":{}}'));
  const release = activateTutorialMutationGuard();
  try {
    const forbidden = [
      ['/member/cultivations', 'POST'],
      ['/member/cultivations/11', 'PATCH'],
      ['/member/cultivations/11/confirm', 'POST'],
      ['/member/cultivations/11/archive', 'POST'],
      ['/member/cultivations/11/restore', 'POST'],
      ['/member/cultivations/selection', 'PUT'],
      ['/member/cultivations/bulk-care', 'POST'],
      ['/member/cultivations/11/care-actions', 'POST'],
      ['/member/care-occurrences/22/complete', 'POST'],
      ['/member/care-occurrences/22/resolve-concern', 'POST'],
      ['/member/cultivations/11/care-plan/accept', 'POST'],
      ['/member/cultivations/11/care-plan/context', 'PATCH'],
      ['/member/cultivations/11/care-plan/actions/44', 'PUT'],
      ['/member/schedules', 'POST'],
      ['/member/schedules/1', 'PATCH'],
      ['/member/notifications/22/read', 'PATCH'],
      ['/member/notifications/22/dismiss', 'PATCH'],
      ['/member/notifications/read-all', 'POST'],
      ['/member/rewards/daily', 'POST'],
      ['/member/weather/location', 'PUT'],
      ['/member/weather/location', 'DELETE'],
      ['/member/weather/location', 'PATCH'],
      ['/member/weather/refresh', 'POST'],
      ['/member/profile', 'PATCH'],
      ['/member/preferences', 'PATCH'],
      ['/member/chat/conversations', 'POST'],
      ['/member/chat/conversations/22/messages', 'POST'],
      ['/member/chat/conversations/22', 'DELETE'],
      ['/member/unaudited-read', 'GET'],
    ];
    for (const [path, method] of forbidden) await assert.rejects(memberApi(path, method), blocked);
    await assert.rejects(uploadDataImage('data:image/jpeg;base64,', '/member/chat/media'), blocked);
    assert.equal(fetch.mock.callCount(), 0);

    await memberApi('/member/care-occurrences?from=2026-01-01&to=2026-01-02');
    await memberApi('/member/cultivations/12/care-plan');
    await memberApi('/member/weather/location/search', 'POST', { query: 'Bandung' });
    await memberApi('/member/tutorial/progress?ignored=', 'GET');
    await memberApi('/member/tutorial/progress', 'patch', { operation: 'dismiss-invitation' });
    await memberApi('/auth/logout', 'POST', {});
    assert.equal(fetch.mock.callCount(), 6);
  } finally {
    release();
  }
  await memberApi('/member/rewards/daily', 'POST', {});
  assert.equal(fetch.mock.callCount(), 7);
});

test('releasing or clearing a guard leaves other session owners isolated', () => {
  const first = activateTutorialMutationGuard();
  const second = activateTutorialMutationGuard();
  first();
  assert.equal(isTutorialMutationGuardActive(), true);
  clearMemberMemory();
  assert.equal(isTutorialMutationGuardActive(), false);
  const nextSession = activateTutorialMutationGuard();
  second();
  assert.equal(isTutorialMutationGuardActive(), true);
  nextSession();
  assert.equal(isTutorialMutationGuardActive(), false);
});
