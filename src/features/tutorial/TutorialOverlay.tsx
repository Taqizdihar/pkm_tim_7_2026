import {useId, useLayoutEffect, useRef, useState, type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {height, placeBubble, spotlightRect, width, type TutorialPlacement, type TutorialRect} from './geometry.ts';
import type {TutorialTarget} from './targets.ts';
import {useTutorialAnchor, type TargetScope} from './useTutorialAnchor.ts';
import {acceptsTutorialAction, useTutorialInput} from './useTutorialInput.ts';
import './overlay.css';

interface TutorialOverlayProps {
  step: {
    id: string;
    target?: TutorialTarget;
    title: string;
    description: string;
    placement?: TutorialPlacement;
    optional?: boolean;
    fallback?: string;
  };
  index: number;
  total: number;
  chapterTitle?: string;
  preparing?: boolean;
  targetScope?: TargetScope;
  exitRequested?: boolean;
  onCancelExit?: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSkip?: () => void;
  onInteract?: () => void;
  onExit: () => void;
}

const initialMetrics = {width: 360, height: 228, left: 12, top: 12, right: 12, bottom: 12};

function SpotlightMask({viewport, hole}: {viewport: TutorialRect; hole: TutorialRect | null}) {
  const id = useId();
  const mask = {
    width: width(viewport),
    height: height(viewport),
  };
  const cutout = hole && {
    x: hole.left - viewport.left,
    y: hole.top - viewport.top,
    width: width(hole),
    height: height(hole),
    rx: 14,
  };
  return <svg className="tutorial-shade" aria-hidden="true" width={mask.width} height={mask.height}>
    {cutout && <defs><mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} {...mask}>
      <rect {...mask} fill="white" />
      <rect {...cutout} fill="black" />
    </mask></defs>}
    <rect {...mask} mask={cutout ? 'url(#' + id + ')' : undefined} fill="#08150d" fillOpacity=".74" />
    {cutout && <rect {...cutout} fill="none" stroke="#d1e8a9" strokeWidth="2" data-tutorial-cutout />}
  </svg>;
}

function useBubbleMetrics(host: HTMLElement | null) {
  const stage = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const [metrics, setMetrics] = useState(initialMetrics);
  useLayoutEffect(() => {
    const element = stage.current;
    const bubble = card.current;
    if (!element || !bubble) return;
    const measure = () => {
      const style = getComputedStyle(element);
      const rect = bubble.getBoundingClientRect();
      const next = {width: rect.width, height: rect.height, left: parseFloat(style.paddingLeft),
        top: parseFloat(style.paddingTop), right: parseFloat(style.paddingRight), bottom: parseFloat(style.paddingBottom)};
      setMetrics(previous => previous.width === next.width && previous.height === next.height &&
        previous.left === next.left && previous.top === next.top && previous.right === next.right &&
        previous.bottom === next.bottom ? previous : next);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    resize.observe(bubble);
    measure();
    return () => resize.disconnect();
  }, [host]);
  return {stage, card, metrics};
}

export function TutorialOverlay({
  step, index, total, chapterTitle, preparing = false, targetScope, exitRequested = false,
  onCancelExit, onPrevious, onNext, onSkip, onInteract, onExit,
}: TutorialOverlayProps) {
  const [retry, setRetry] = useState(0);
  const [confirmExit, setConfirmExit] = useState(false);
  const confirming = confirmExit || exitRequested;
  const anchor = useTutorialAnchor(step.id, step.target, preparing, targetScope, retry);
  const {stage, card, metrics} = useBubbleMetrics(anchor.host);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const progressId = useId();
  const scene = anchor.viewport;
  const finished = index === total - 1;
  const target = !confirming && anchor.status === 'ready' && anchor.rect && onInteract &&
    acceptsTutorialAction(anchor.target) ? anchor.target : null;
  const hole = !confirming && anchor.rect ? spotlightRect(anchor.rect, anchor.bounds) : null;
  const readingBounds = {
    left: scene.left + metrics.left, top: scene.top + metrics.top,
    right: scene.right - metrics.right,
    bottom: Math.max(scene.top + metrics.top + metrics.height, anchor.bounds.bottom - metrics.bottom),
  };
  const position = placeBubble(readingBounds, hole, metrics, step.placement);
  const popoverStyle: CSSProperties = {
    left: Math.max(metrics.left, position.x - scene.left),
    top: Math.max(metrics.top, position.y - scene.top),
  };
  const pointerStyle = position.side === 'left' || position.side === 'right'
    ? {top: position.pointer} : {left: position.pointer};
  const resume = () => { setConfirmExit(false); onCancelExit?.(); };
  const escape = () => { if (confirming) resume(); else setConfirmExit(true); };

  useTutorialInput(stage, heading, target, step.id + ':' + index, onInteract, escape);
  useLayoutEffect(() => {
    const dialog = anchor.dialog;
    if (!dialog) return;
    dialog.dataset.tutorialHosted = anchor.settlingDialog ? 'waiting' : 'active';
    return () => { delete dialog.dataset.tutorialHosted; };
  }, [anchor.dialog, anchor.settlingDialog]);
  useLayoutEffect(() => {
    if (anchor.settlingDialog) return;
    heading.current?.parentElement?.scrollTo(0, 0);
    card.current?.scrollTo(0, 0);
    heading.current?.focus({preventScroll: true});
  }, [step.id, anchor.host, anchor.settlingDialog, confirming]);

  const missing = anchor.status === 'missing';
  const loading = anchor.status === 'preparing' || anchor.status === 'waiting';
  const compact = height(scene) < 290;
  return createPortal(
    <div ref={stage} className="tutorial-stage" data-tutorial-stage data-tutorial-status={anchor.status}
      data-settling={anchor.settlingDialog ? 'true' : undefined} data-tutorial-step={step.id}
      style={{left: scene.left, top: scene.top, width: width(scene), height: height(scene),
        '--tutorial-viewport-height': height(scene) + 'px'} as CSSProperties}>
      <SpotlightMask viewport={scene} hole={hole} />
      <div className="tutorial-bubble" style={popoverStyle} data-side={position.side}>
        {position.pointer !== undefined && <span className="tutorial-bubble-pointer" style={pointerStyle} aria-hidden="true" />}
        <section ref={card} className="tutorial-bubble-card" data-tutorial-bubble
          data-compact={compact ? 'true' : undefined}
          role={anchor.dialog ? 'region' : 'dialog'}
          aria-modal={!anchor.dialog && !target ? true : undefined}
          aria-labelledby={titleId}>
          {!confirming && <div className="tutorial-bubble-toolbar">
            <p id={progressId} data-tour="tutorial.progress">
              {chapterTitle && <strong>{chapterTitle}</strong>}
              <span>Langkah {index + 1} dari {total}</span>
            </p>
            <button type="button" className="icon-button" data-tour="tutorial.exit" aria-label="Keluar dari panduan" onClick={escape}>
              <X size={20} aria-hidden="true" />
            </button>
          </div>}
          <div className="tutorial-bubble-body" data-tutorial-reading={compact ? '' : undefined}
            tabIndex={compact ? 0 : undefined} aria-labelledby={compact ? titleId : undefined}>
            <h2 ref={heading} id={titleId} tabIndex={-1}
              aria-describedby={confirming ? descriptionId : progressId + ' ' + descriptionId}>
              {confirming ? 'Hentikan panduan?' : step.title}
            </h2>
            <p id={descriptionId}>{confirming ? 'Anda dapat melanjutkan dari langkah ini kapan saja.' : step.description}</p>
            {!confirming && <p className="tutorial-anchor-status" role="status">
              {loading ? 'Membuka bagian ini…' : missing ? step.fallback ?? 'Bagian ini belum tersedia. Coba lagi atau lanjutkan panduan.' : ''}
            </p>}
          </div>
          {confirming ? <div className="tutorial-bubble-actions tutorial-exit-actions">
            <button type="button" className="app-button app-button--secondary" onClick={resume}>Lanjut belajar</button>
            <button type="button" className="app-button" onClick={onExit}>Keluar dari panduan</button>
          </div> : <footer className="tutorial-bubble-footer">
            <progress className="tutorial-bubble-progress" aria-label="Progres panduan" value={index + 1} max={total} />
            <div className="tutorial-bubble-actions">
              <button type="button" className="app-button app-button--secondary" data-tour="tutorial.previous"
                disabled={index === 0} onClick={onPrevious}>Kembali</button>
              <button type="button" className="app-button" data-tour={finished ? 'tutorial.finish' : 'tutorial.next'}
                onClick={onNext}>{finished ? 'Selesai' : 'Lanjut'}</button>
            </div>
            {(missing || step.optional && onSkip) && <div className="tutorial-bubble-extras">
              {missing && <button type="button" className="text-button" onClick={() => setRetry(value => value + 1)}>Coba lagi</button>}
              {onSkip && <button type="button" className="text-button" data-tour="tutorial.skip" onClick={onSkip}>Lewati langkah ini</button>}
            </div>}
          </footer>}
        </section>
      </div>
    </div>,
    anchor.host ?? document.body,
  );
}
