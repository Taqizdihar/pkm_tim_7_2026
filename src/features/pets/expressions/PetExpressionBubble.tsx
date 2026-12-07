import type {CSSProperties, Ref} from 'react';
import type {PetType} from '../../../types/index.ts';
import {expressionRegistry} from './expressionRegistry.ts';
import type {PetExpressionId} from './expressionRegistry.ts';
import './petExpressions.css';

const anchors: Record<string, [number, number]> = {
  petelur: [76, 18], lele: [75, 20], nila: [76, 20], mas: [76, 20],
  sorgum: [76, 15], kangkung: [79, 16], sawi: [79, 18], selada: [79, 20],
  melon: [78, 17], semangka: [74, 16], cabai: [80, 17],
};

export function PetExpressionBubble({ref, expression, emoji, category, speciesSlug}: {
  ref?: Ref<HTMLSpanElement>;
  expression?: PetExpressionId;
  emoji?:string;
  category: PetType;
  speciesSlug: string;
}) {
  const [left, top] = anchors[speciesSlug] || [78, 18];
  return <span ref={ref} className={`pet-expression${expression ? ' is-visible' : ''}`}
    style={{'--expression-left': `${left}%`, '--expression-top': `${top}%`} as CSSProperties}
    data-expression={expression || undefined} aria-hidden="true">
    {expression && (emoji??expressionRegistry[expression].emoji[category])}
  </span>;
}
