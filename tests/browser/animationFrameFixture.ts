import type {Page} from '@playwright/test';

export async function controlFrames(page: Page) {
  // Keep React's suspense and dialog timers live while sampling identical frame times.
  await page.addInitScript(() => {
    const pending = new Map<number, FrameRequestCallback>();
    let sequence = 0;
    let time = 0;
    window.requestAnimationFrame = callback => {
      const id = ++sequence;
      pending.set(id, callback);
      return id;
    };
    window.cancelAnimationFrame = id => {pending.delete(id);};
    Object.defineProperty(window, 'advanceFixtureFrames', {value: (milliseconds: number) => {
      const end = time + milliseconds;
      for (let frame = Math.floor(time / 16) * 16 + 16; frame <= end; frame += 16) {
        const callbacks = [...pending.keys()];
        for (const id of callbacks) {
          const callback = pending.get(id);
          pending.delete(id);
          callback?.(frame);
        }
      }
      time = end;
    }});
  });
}

export function advanceFrames(page: Page, milliseconds: number) {
  return page.evaluate(ms => (window as unknown as {
    advanceFixtureFrames: (duration: number) => void;
  }).advanceFixtureFrames(ms), milliseconds);
}
