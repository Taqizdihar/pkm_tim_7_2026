import {useLayoutEffect, useState} from 'react';
import {height, intersect, width, type TutorialRect} from './geometry.ts';
import {tutorialTargetSelector, type TutorialTarget} from './targets.ts';

export interface TargetScope {
  dialog?: boolean;
  petId?: string;
  occurrenceId?: string;
  notificationId?: string;
}

interface Anchor {
  stepId: string;
  dialog: HTMLDialogElement | null;
  host: HTMLElement | null;
  viewport: TutorialRect;
  bounds: TutorialRect;
  target: HTMLElement | null;
  rect: TutorialRect | null;
  status: 'preparing' | 'waiting' | 'missing' | 'ready';
  settlingDialog?: boolean;
}

function viewportRect(): TutorialRect {
  const visual = window.visualViewport;
  const left = visual?.offsetLeft ?? 0;
  const top = visual?.offsetTop ?? 0;
  return {left, top, right: left + (visual?.width ?? document.documentElement.clientWidth),
    bottom: top + (visual?.height ?? window.innerHeight)};
}

function sameRect(a: TutorialRect | null, b: TutorialRect | null) {
  return a === b || Boolean(a && b && Math.abs(a.left - b.left) < 0.25 && Math.abs(a.top - b.top) < 0.25 &&
    Math.abs(a.right - b.right) < 0.25 && Math.abs(a.bottom - b.bottom) < 0.25);
}

const activeModal = () => Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1) ?? null;

function rendered(element: HTMLElement) {
  return element.isConnected && !element.closest('[hidden], [aria-hidden="true"], [inert]:not([data-tour-controlled])') &&
    element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible' &&
    width(element.getBoundingClientRect()) >= 1 && height(element.getBoundingClientRect()) >= 1;
}

function resolveTarget(
  target: TutorialTarget,
  dialog: HTMLDialogElement | null,
  scope: TargetScope,
  surface: HTMLElement,
  viewport: TutorialRect,
) {
  if (scope.dialog !== undefined && scope.dialog !== Boolean(dialog)) return null;
  const candidates = [...(dialog ?? surface).querySelectorAll<HTMLElement>(tutorialTargetSelector(target))]
    .filter(node => node.closest('dialog') === dialog && rendered(node) &&
      (!scope.petId || node.closest<HTMLElement>('[data-pet-id]')?.dataset.petId === scope.petId) &&
      (!scope.occurrenceId || node.closest<HTMLElement>('[data-occurrence-id]')?.dataset.occurrenceId === scope.occurrenceId) &&
      (!scope.notificationId || node.closest<HTMLElement>('[data-notification-id]')?.dataset.notificationId === scope.notificationId));
  return candidates.find(node => intersect(node.getBoundingClientRect(), viewport)) ?? candidates[0] ?? null;
}

function screenBounds(viewport: TutorialRect, surface: HTMLElement, target: HTMLElement | null) {
  const stage = {...viewport};
  const nav = surface.querySelector('.app-nav');
  if (nav && !nav.contains(target) && getComputedStyle(nav).position === 'fixed') {
    const navRect = intersect(nav.getBoundingClientRect(), viewport);
    if (navRect && height(stage) - height(navRect) > 160) stage.bottom = navRect.top;
  }
  return stage;
}

function visibleRect(
  element: HTMLElement,
  bounds: TutorialRect,
  dialog: HTMLDialogElement | null,
  surface: HTMLElement,
) {
  const limits = {...bounds};
  const fixed = getComputedStyle(element).position === 'fixed' || Boolean(element.closest('.app-nav, .consultation-composer'));
  const sticky = dialog?.querySelector('.dialog-sheet-handle') ??
    surface.querySelector('.sc-header, .consultation-header, .rank-header');
  if (sticky && !element.contains(sticky) && !sticky.contains(element) && getComputedStyle(sticky).position === 'sticky') {
    const stickyRect = sticky.getBoundingClientRect();
    const parentTop = dialog?.getBoundingClientRect().top ?? limits.top;
    if (stickyRect.top <= Math.max(limits.top, parentTop) + 1) limits.top = Math.max(limits.top, stickyRect.bottom);
  }
  for (let ancestor = element.parentElement; ancestor && ancestor !== surface && !fixed; ancestor = ancestor.parentElement) {
    const style = getComputedStyle(ancestor);
    const rect = ancestor.getBoundingClientRect();
    if (style.overflowX !== 'visible') {
      limits.left = Math.max(limits.left, rect.left + ancestor.clientLeft);
      limits.right = Math.min(limits.right, rect.left + ancestor.clientLeft + ancestor.clientWidth);
    }
    if (style.overflowY !== 'visible') {
      limits.top = Math.max(limits.top, rect.top + ancestor.clientTop);
      limits.bottom = Math.min(limits.bottom, rect.top + ancestor.clientTop + ancestor.clientHeight);
    }
    if (ancestor === dialog) break;
  }
  return intersect(element.getBoundingClientRect(), limits);
}

function sufficientlyVisible(target: HTMLElement, rect: TutorialRect | null, bounds: TutorialRect) {
  if (!rect) return false;
  const targetRect = target.getBoundingClientRect();
  return width(rect) >= Math.min(width(targetRect), width(bounds)) * .8 &&
    height(rect) >= Math.min(height(targetRect), height(bounds)) * .8;
}

export function useTutorialAnchor(
  stepId: string,
  targetId: TutorialTarget | undefined,
  preparing: boolean,
  scope: TargetScope | undefined,
  retry: number,
) {
  const [anchor, setAnchor] = useState<Anchor>(() => {
    const viewport = viewportRect();
    return {stepId, viewport, bounds: viewport, dialog: null, host: null, target: null, rect: null, status: 'waiting'};
  });
  const {dialog, petId, occurrenceId, notificationId} = scope ?? {};
  useLayoutEffect(() => {
    const surface = document.querySelector<HTMLElement>('.garden-shell') ?? document.body;
    const visual = window.visualViewport;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const observedAnimations = new WeakSet<Animation>();
    let frame = 0;
    let timedOut = false;
    let disposed = false;
    let lastDialog: HTMLDialogElement | null = null;
    let lastTarget: HTMLElement | null = null;
    let scrollUntil = 0;
    let scrollStarted = 0;
    let initialTarget = true;
    let wasVisible = false;
    let scrollViewport = viewportRect();
    let previousRect: TutorialRect | null = null;

    const schedule = () => {
      if (!disposed && !frame) frame = window.requestAnimationFrame(measure);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(surface);
    const nav = surface.querySelector('.app-nav');
    if (nav) resize.observe(nav);
    const mutations = new MutationObserver(records => {
      if (records.some(record => !(record.target instanceof Element && record.target.closest('[data-tutorial-stage]')))) schedule();
    });
    mutations.observe(surface, {subtree: true, childList: true, attributes: true,
      attributeFilter: ['class', 'hidden', 'disabled', 'aria-hidden', 'aria-disabled', 'open', 'data-tour', 'data-sheet']});
    mutations.observe(document.documentElement, {attributes: true, attributeFilter: ['style']});

    function measure() {
      frame = 0;
      const viewport = viewportRect();
      const modal = activeModal();
      if (modal !== lastDialog) {
        if (lastDialog) resize.unobserve(lastDialog);
        if (modal) resize.observe(modal);
        lastDialog = modal;
      }
      const host = modal?.querySelector<HTMLElement>('[data-tutorial-dialog-host]') ?? modal;
      const animations = modal?.getAnimations().filter(animation => animation.pending || animation.playState === 'running') ?? [];
      for (const animation of animations) {
        if (!observedAnimations.has(animation)) {
          observedAnimations.add(animation);
          void animation.finished.then(schedule, schedule);
        }
      }
      const settlingDialog = animations.length > 0;
      const target = targetId && !preparing && !settlingDialog
        ? resolveTarget(targetId, modal, {dialog, petId, occurrenceId, notificationId}, surface, viewport)
        : null;
      if (target !== lastTarget) {
        if (lastTarget) resize.unobserve(lastTarget);
        if (target) resize.observe(target);
        lastTarget = target;
        initialTarget = true;
        wasVisible = false;
        scrollUntil = 0;
      }
      const bounds = modal || target?.closest('.app-nav') ? viewport : screenBounds(viewport, surface, target);
      let rect = target ? visibleRect(target, bounds, modal, surface) : null;
      const now = performance.now();
      if (Math.abs(width(viewport) - width(scrollViewport)) >= 24 || Math.abs(height(viewport) - height(scrollViewport)) >= 24) {
        scrollViewport = viewport;
        initialTarget = true;
      }
      if (target && initialTarget) {
        initialTarget = false;
        if (!sufficientlyVisible(target, rect, bounds)) {
          scrollStarted = now;
          scrollUntil = now + (reducedMotion.matches ? 35 : 550);
          target.scrollIntoView({behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'center', inline: 'nearest'});
        }
      }
      if (target && now < scrollUntil) {
        const scrollSettled = now - scrollStarted > 140 && sameRect(rect, previousRect) && sufficientlyVisible(target, rect, bounds);
        if (!scrollSettled) {
          previousRect = rect;
          rect = null;
          schedule();
        }
      }
      if (rect) wasVisible = true;
      const status = preparing ? 'preparing' : settlingDialog ? 'waiting'
        : wasVisible || !targetId ? 'ready' : timedOut ? 'missing' : 'waiting';
      setAnchor(previous => previous.stepId === stepId && previous.status === status &&
        previous.settlingDialog === settlingDialog && previous.target === target && previous.host === host &&
        sameRect(previous.viewport, viewport) && sameRect(previous.bounds, bounds) && sameRect(previous.rect, rect)
        ? previous : {stepId, status, settlingDialog, target, dialog: modal, host, viewport, bounds, rect});
    }

    const timeout = window.setTimeout(() => { timedOut = true; schedule(); }, 5_000);
    measure();
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    document.addEventListener('scroll', schedule, {capture: true, passive: true});
    document.addEventListener('transitionend', schedule, true);
    visual?.addEventListener('resize', schedule);
    visual?.addEventListener('scroll', schedule);
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      window.cancelAnimationFrame(frame);
      mutations.disconnect();
      resize.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      document.removeEventListener('scroll', schedule, true);
      document.removeEventListener('transitionend', schedule, true);
      visual?.removeEventListener('resize', schedule);
      visual?.removeEventListener('scroll', schedule);
    };
  }, [stepId, targetId, preparing, dialog, petId, occurrenceId, notificationId, retry]);
  return anchor.stepId === stepId && !preparing ? anchor :
    {...anchor, stepId, target: null, rect: null, status: 'preparing' as const};
}
