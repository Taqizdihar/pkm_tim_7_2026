import {useCallback, useEffect, useRef, useState} from 'react';
import {acceptsExpression, ambientExpressionDelay, expressionRegistry, resolvePetExpression} from './expressionRegistry.ts';
import type {PetExpressionContext, PetExpressionId, PetInteraction} from './expressionRegistry.ts';

export function usePetExpressions(context: PetExpressionContext, active: boolean, careSuccessId?: string) {
  const [expression, setExpression] = useState<PetExpressionId>();
  const current = useRef<PetExpressionId | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const schedule = useRef<() => void>(() => {});
  const enabled = useRef(false);
  const latestContext = useRef(context);
  const shownCare = useRef<string | undefined>(undefined);
  latestContext.current = context;

  const clear = useCallback(() => {
    clearTimeout(timer.current);
    current.current = undefined;
    setExpression(undefined);
  }, []);

  const show = useCallback((next: PetExpressionId) => {
    if (!enabled.current || !acceptsExpression(current.current, next)) return false;
    clearTimeout(timer.current);
    current.current = next;
    setExpression(next);
    timer.current = setTimeout(() => {
      current.current = undefined;
      setExpression(undefined);
      schedule.current();
    }, expressionRegistry[next].durationMs);
    return true;
  }, []);

  useEffect(() => {
    enabled.current = active;
    clear();
    schedule.current = () => {
      if (!enabled.current) return;
      timer.current = setTimeout(() => show(resolvePetExpression(latestContext.current)), ambientExpressionDelay());
    };
    schedule.current();
    return () => {
      enabled.current = false;
      clearTimeout(timer.current);
    };
  }, [active, context.category, context.speciesSlug, context.visualState, clear, show]);

  useEffect(() => {
    if (active && careSuccessId && shownCare.current !== careSuccessId) {
      if (show('care-success')) shownCare.current = careSuccessId;
    }
  }, [active, careSuccessId, show]);

  const interact = useCallback((interaction: PetInteraction) => show(interaction), [show]);
  return {expression, interact};
}
