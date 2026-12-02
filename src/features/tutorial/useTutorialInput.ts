import {useLayoutEffect, useRef} from 'react';
import type {RefObject} from 'react';

const interactive = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex^="-"]), [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"]';
const captured = ['click', 'auxclick', 'dblclick', 'contextmenu', 'dragstart', 'beforeinput', 'input', 'change', 'reset', 'submit'];

export function acceptsTutorialAction(element: HTMLElement | null): element is HTMLElement {
  return Boolean(element?.isConnected && element.matches('button:not(:disabled), a[href]') &&
    !element.closest('[aria-disabled="true"], [inert]:not([data-tour-controlled])'));
}

export function useTutorialInput(
  stage: RefObject<HTMLDivElement | null>,
  heading: RefObject<HTMLHeadingElement | null>,
  target: HTMLElement | null,
  actionKey: string,
  onInteract: (() => void) | undefined,
  onEscape: () => void,
) {
  const current = useRef({target, actionKey, onInteract, onEscape});
  const lastAction = useRef<string | null>(null);
  current.current = {target, actionKey, onInteract, onEscape};

  useLayoutEffect(() => {
    const controlled = new Set<HTMLElement>();
    const stop = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };
    const isInStage = (element: EventTarget | null) => element instanceof Node && Boolean(stage.current?.contains(element));
    const isTarget = (element: EventTarget | null) => element instanceof Node && Boolean(current.current.target?.contains(element));
    const exempt = (element: HTMLElement) => isInStage(element) || element.contains(stage.current) ||
      element.contains(current.current.target);
    const release = (element: HTMLElement) => { element.removeAttribute('data-tour-controlled'); element.inert = false; };
    const focusHeading = () => heading.current?.focus({preventScroll: true});

    function restrictControls() {
      for (const element of controlled) {
        if (exempt(element) || !element.isConnected) {
          release(element);
          controlled.delete(element);
        }
      }
      for (const element of document.querySelectorAll<HTMLElement>(interactive)) {
        if (controlled.has(element) || element.inert || exempt(element)) continue;
        element.setAttribute('data-tour-controlled', '');
        element.inert = true;
        controlled.add(element);
      }
    }

    const intercept = (event: Event) => {
      if (isInStage(event.target) && event.type !== 'submit' && event.type !== 'reset') return;
      stop(event);
      if (event.type !== 'click' || !isTarget(event.target) || !acceptsTutorialAction(current.current.target)) return;
      const {actionKey, onInteract: interact} = current.current;
      if (lastAction.current === actionKey) return;
      lastAction.current = actionKey;
      interact?.();
    };
    const focus = (event: FocusEvent) => {
      if (!isInStage(event.target) && !isTarget(event.target)) focusHeading();
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        stop(event);
        current.current.onEscape();
        return;
      }
      if (event.key === 'Tab') {
        stop(event);
        const controls = [...(stage.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [data-tutorial-reading]') ?? [])];
        if (acceptsTutorialAction(current.current.target)) controls.push(current.current.target);
        if (!controls.length) return;
        const index = controls.indexOf(document.activeElement as HTMLElement);
        const offset = event.shiftKey ? -1 : 1;
        controls[index === -1 ? (event.shiftKey ? controls.length - 1 : 0)
          : (index + offset + controls.length) % controls.length].focus();
        return;
      }
      if ((event.key === 'Enter' || event.key === ' ') && !isInStage(event.target) && !isTarget(event.target)) stop(event);
    };
    const nativeCancel = (event: Event) => {
      stop(event);
      current.current.onEscape();
    };

    restrictControls();
    const observer = new MutationObserver(restrictControls);
    observer.observe(document.body, {childList: true, subtree: true});
    for (const event of captured) document.addEventListener(event, intercept, true);
    document.addEventListener('focusin', focus, true);
    document.addEventListener('keydown', keyboard, true);
    document.addEventListener('cancel', nativeCancel, true);
    return () => {
      observer.disconnect();
      for (const element of controlled) release(element);
      for (const event of captured) document.removeEventListener(event, intercept, true);
      document.removeEventListener('focusin', focus, true);
      document.removeEventListener('keydown', keyboard, true);
      document.removeEventListener('cancel', nativeCancel, true);
    };
  }, [stage, heading, target]);

  useLayoutEffect(() => { lastAction.current = null; }, [actionKey]);
}
