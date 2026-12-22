import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import { flushSync } from 'react-dom';
import type { PdfNavigationMode } from './navigation-mode';
import {
  adjustPanForPinch,
  adjustScrollForPinch,
  clampPan,
  clampScale,
  computeTouchPinchScale,
  isScaleZoomed,
  touchCenter,
  touchDistance,
  type Pan,
  type Point,
  type ViewportBounds,
} from '../geometry';

type GestureSession =
  | {
      kind: 'pinch';
      initialDistance: number;
      initialScale: number;
      initialPan: Pan;
      initialCenter: Point;
      initialScroll: Pan;
      /** Page centre on screen before any pan, the origin the scale transform uses. */
      contentOrigin: Point;
      lastCenterDelta: Pan;
    }
  | {
      kind: 'pan';
      pointerId?: number;
      start: Point;
      initialPan: Pan;
      initialScroll: Pan;
    };

/**
 * Vertical-mode one-finger scroll is driven here instead of by the browser, so a fast
 * swipe glides less far than native momentum and doesn't overshoot the next system.
 */
const FLING_TIME_CONSTANT_MS = 180; // lower = more friction (native is ~325+)
const FLING_MAX_VELOCITY = 2.2; // px/ms cap at release
const FLING_MIN_VELOCITY = 0.02; // px/ms where the glide stops
const FLING_SAMPLE_WINDOW_MS = 100;

type TouchScrollSession = {
  touchId: number;
  start: Point;
  initialScroll: Pan;
  samples: { t: number; x: number; y: number }[];
};

type PendingScrollRestore = {
  scroll: Pan;
  focalInContainer: Point;
  scaleRatio: number;
  centerDelta: Pan;
};

type WheelAnchor = {
  scroll: Pan;
  scale: number;
  focalInContainer: Point;
};

type UsePdfViewportGesturesOptions = {
  viewportRef: RefObject<HTMLElement | null>;
  contentRef: RefObject<HTMLElement | null>;
  renderScale: number;
  setRenderScale: Dispatch<SetStateAction<number>>;
  fitScale: number;
  navigation: PdfNavigationMode;
  lockPageGestures: boolean;
  /** Leitura linha a linha: sem zoom, um dedo não rola (o leitor trata o swipe). */
  lineStepping?: boolean;
  enabled: boolean;
  onDoubleTap?: () => void;
  onSingleTap?: (point: Point) => void;
  onDisplayScaleChange?: (scale: number) => void;
};

const TAP_MOVE_PX = 10;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_DISTANCE_PX = 32;
const SINGLE_TAP_DELAY_MS = 300;
const WHEEL_COMMIT_MS = 120;

function pointFromTouch(touch: Touch): Point {
  return { x: touch.clientX, y: touch.clientY };
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element
    && Boolean(
      target.closest(
        "button, select, input, textarea, a, [role='button'], [contenteditable='true']",
      ),
    )
  );
}

/** How far the page still is from its place while its entry animation runs. */
function slideOffsetX(content: HTMLElement): number {
  const transform = content.parentElement && getComputedStyle(content.parentElement).transform;
  return transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m41 : 0;
}

export function usePdfViewportGestures({
  viewportRef,
  contentRef,
  renderScale,
  setRenderScale,
  fitScale,
  navigation,
  lockPageGestures,
  lineStepping = false,
  enabled,
  onDoubleTap,
  onSingleTap,
  onDisplayScaleChange,
}: UsePdfViewportGesturesOptions) {
  const [pan, setPan] = useState<Pan>({ x: 0, y: 0 });
  const [isGesturing, setIsGesturing] = useState(false);
  const [visualScaleRatio, setVisualScaleRatio] = useState(1);
  const [displayScale, setDisplayScale] = useState(renderScale);

  const panRef = useRef(pan);
  panRef.current = pan;
  const renderScaleRef = useRef(renderScale);
  renderScaleRef.current = renderScale;
  const liveScaleRef = useRef(renderScale);
  const fitScaleRef = useRef(fitScale);
  fitScaleRef.current = fitScale;
  const lockPageGesturesRef = useRef(lockPageGestures);
  lockPageGesturesRef.current = lockPageGestures;
  const lineSteppingRef = useRef(lineStepping);
  lineSteppingRef.current = lineStepping;
  const navigationRef = useRef(navigation);
  navigationRef.current = navigation;
  const onDoubleTapRef = useRef(onDoubleTap);
  onDoubleTapRef.current = onDoubleTap;
  const onSingleTapRef = useRef(onSingleTap);
  onSingleTapRef.current = onSingleTap;
  const onDisplayScaleChangeRef = useRef(onDisplayScaleChange);
  onDisplayScaleChangeRef.current = onDisplayScaleChange;

  const sessionRef = useRef<GestureSession | null>(null);
  const touchScrollRef = useRef<TouchScrollSession | null>(null);
  const flingFrameRef = useRef<number>(0);
  /** Page centre before a scale commit, so the pan can absorb the re-layout shift. */
  const originBeforeCommitRef = useRef<Point | null>(null);
  const ratioFrameRef = useRef<number>(0);
  /** Scroll/pan for the pending pinch frame, applied right after the new scale is committed. */
  const pendingPinchApplyRef = useRef<(() => void) | null>(null);
  const wheelCommitTimeoutRef = useRef<number>(0);
  const pendingScrollRestoreRef = useRef<PendingScrollRestore | null>(null);
  const wheelAnchorRef = useRef<WheelAnchor | null>(null);
  const prevRenderScaleForScrollRef = useRef(renderScale);
  const tapStartRef = useRef<Point | null>(null);
  const tapMovedRef = useRef(false);
  const pinchOccurredRef = useRef(false);
  const lastTapRef = useRef<{ point: Point; time: number } | null>(null);
  const singleTapTimeoutRef = useRef<number>(0);

  const isZoomed = isScaleZoomed(displayScale, fitScale);

  const scheduleVisualRatioUpdate = useCallback(() => {
    if (ratioFrameRef.current) {
      return;
    }

    ratioFrameRef.current = requestAnimationFrame(() => {
      ratioFrameRef.current = 0;
      const ratio =
        renderScaleRef.current > 0 ? liveScaleRef.current / renderScaleRef.current : 1;
      // Commit the transform and then move scroll/pan in the same frame: if the scroll
      // moved before the content grew (or the other way round), the page jumped and
      // flickered while pinching.
      flushSync(() => {
        setVisualScaleRatio(ratio);
        setDisplayScale(liveScaleRef.current);
      });
      const apply = pendingPinchApplyRef.current;
      pendingPinchApplyRef.current = null;
      if (apply) {
        flushSync(apply);
      }
      onDisplayScaleChangeRef.current?.(liveScaleRef.current);
    });
  }, []);

  const queueVerticalScrollRestore = useCallback(
    (nextScale: number) => {
      if (navigationRef.current === 'horizontal') {
        return;
      }

      const viewport = viewportRef.current;
      const fromScale = renderScaleRef.current;
      if (!viewport || fromScale <= 0 || Math.abs(nextScale - fromScale) <= 0.001) {
        return;
      }

      const session = sessionRef.current;
      if (session?.kind === 'pinch') {
        const rect = viewport.getBoundingClientRect();
        pendingScrollRestoreRef.current = {
          scroll: session.initialScroll,
          focalInContainer: {
            x: session.initialCenter.x - rect.left,
            y: session.initialCenter.y - rect.top,
          },
          scaleRatio: session.initialScale > 0 ? nextScale / session.initialScale : 1,
          centerDelta: session.lastCenterDelta,
        };
        return;
      }

      const wheelAnchor = wheelAnchorRef.current;
      if (wheelAnchor) {
        pendingScrollRestoreRef.current = {
          scroll: wheelAnchor.scroll,
          focalInContainer: wheelAnchor.focalInContainer,
          scaleRatio: wheelAnchor.scale > 0 ? nextScale / wheelAnchor.scale : 1,
          centerDelta: { x: 0, y: 0 },
        };
        wheelAnchorRef.current = null;
      }
    },
    [viewportRef],
  );

  /** Client position of the page's centre without its pan or entry slide (scale keeps the centre fixed). */
  const measureContentOrigin = useCallback((): Point | null => {
    const content = contentRef.current;
    if (!content) {
      return null;
    }
    const rect = content.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2 - panRef.current.x - slideOffsetX(content),
      y: rect.top + rect.height / 2 - panRef.current.y,
    };
  }, [contentRef]);

  const commitLiveRenderScale = useCallback(() => {
    const pendingApply = pendingPinchApplyRef.current;
    pendingPinchApplyRef.current = null;
    if (pendingApply) {
      // Render the last pan now: the page centre measured below must match the DOM.
      flushSync(pendingApply);
    }
    if (ratioFrameRef.current) {
      cancelAnimationFrame(ratioFrameRef.current);
      ratioFrameRef.current = 0;
    }

    const next = clampScale(liveScaleRef.current);
    queueVerticalScrollRestore(next);
    liveScaleRef.current = next;
    setDisplayScale(next);
    setVisualScaleRatio(1);

    if (Math.abs(next - renderScaleRef.current) > 0.001) {
      if (navigationRef.current === 'horizontal') {
        originBeforeCommitRef.current = measureContentOrigin();
      }
      setRenderScale(next);
    }
  }, [measureContentOrigin, queueVerticalScrollRestore, setRenderScale]);

  const previewLiveScale = useCallback(
    (next: number) => {
      liveScaleRef.current = clampScale(next);
      scheduleVisualRatioUpdate();
    },
    [scheduleVisualRatioUpdate],
  );

  const viewportCenterPoint = useCallback((): Point | null => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return null;
    }
    const rect = viewport.getBoundingClientRect();
    return {
      x: rect.left + viewport.clientLeft + viewport.clientWidth / 2,
      y: rect.top + viewport.clientTop + viewport.clientHeight / 2,
    };
  }, [viewportRef]);

  const measureBounds = useCallback((): ViewportBounds | null => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) {
      return null;
    }

    const ratio =
      renderScaleRef.current > 0 ? liveScaleRef.current / renderScaleRef.current : 1;

    return {
      pageWidth: content.offsetWidth * ratio,
      pageHeight: content.offsetHeight * ratio,
      viewportWidth: viewport.clientWidth,
      viewportHeight: viewport.clientHeight,
      layoutOffset: (() => {
        const origin = measureContentOrigin();
        const center = viewportCenterPoint();
        return origin && center ? { x: origin.x - center.x, y: origin.y - center.y } : undefined;
      })(),
    };
  }, [contentRef, measureContentOrigin, viewportCenterPoint, viewportRef]);

  const applyClampedPan = useCallback(
    (next: Pan) => {
      const bounds = measureBounds();
      const origin = navigationRef.current === 'horizontal' ? 'center' : 'topLeft';
      const clamped = bounds ? clampPan(next, bounds, origin) : next;
      panRef.current = clamped;
      setPan(clamped);
    },
    [measureBounds],
  );

  const resetPan = useCallback(() => {
    panRef.current = { x: 0, y: 0 };
    setPan({ x: 0, y: 0 });
    if (navigationRef.current !== 'horizontal') {
      return;
    }

    const viewport = viewportRef.current;
    if (viewport) {
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
    }
  }, [viewportRef]);

  useEffect(() => {
    liveScaleRef.current = renderScale;
    setDisplayScale(renderScale);
    setVisualScaleRatio(1);
  }, [renderScale]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const previousScale = prevRenderScaleForScrollRef.current;
    prevRenderScaleForScrollRef.current = renderScale;

    if (navigationRef.current !== 'horizontal' && viewport) {
      const pending = pendingScrollRestoreRef.current;
      pendingScrollRestoreRef.current = null;

      if (pending) {
        const nextScroll = adjustScrollForPinch(
          pending.scroll,
          pending.focalInContainer,
          pending.scaleRatio,
        );
        viewport.scrollLeft = Math.max(0, nextScroll.x - pending.centerDelta.x);
        viewport.scrollTop = Math.max(0, nextScroll.y - pending.centerDelta.y);
      } else if (previousScale > 0 && Math.abs(renderScale - previousScale) > 0.001) {
        const nextScroll = adjustScrollForPinch(
          { x: viewport.scrollLeft, y: viewport.scrollTop },
          { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 },
          renderScale / previousScale,
        );
        viewport.scrollLeft = Math.max(0, nextScroll.x);
        viewport.scrollTop = Math.max(0, nextScroll.y);
      }
    }

    if (navigationRef.current === 'horizontal') {
      // The page is laid out top-aligned, so re-rendering at a new size moves its centre;
      // shift the pan by the same amount so what was under the fingers stays put.
      const before = originBeforeCommitRef.current;
      originBeforeCommitRef.current = null;
      const after = measureContentOrigin();
      if (before && after) {
        panRef.current = {
          x: panRef.current.x + before.x - after.x,
          y: panRef.current.y + before.y - after.y,
        };
      }
    }

    if (!isScaleZoomed(liveScaleRef.current, fitScale)) {
      if (panRef.current.x !== 0 || panRef.current.y !== 0) {
        resetPan();
      }
      return;
    }
    applyClampedPan(panRef.current);
  }, [
    applyClampedPan,
    fitScale,
    measureContentOrigin,
    resetPan,
    renderScale,
    viewportRef,
  ]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!enabled || !viewport) {
      return;
    }

    const viewportCenter = (): Point => {
      const rect = viewport.getBoundingClientRect();
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    };

    const cancelScheduledSingleTap = () => {
      if (singleTapTimeoutRef.current) {
        window.clearTimeout(singleTapTimeoutRef.current);
        singleTapTimeoutRef.current = 0;
      }
    };

    const clearWheelCommitTimeout = () => {
      if (wheelCommitTimeoutRef.current) {
        window.clearTimeout(wheelCommitTimeoutRef.current);
        wheelCommitTimeoutRef.current = 0;
      }
    };

    const scheduleWheelCommit = () => {
      clearWheelCommitTimeout();
      wheelCommitTimeoutRef.current = window.setTimeout(() => {
        wheelCommitTimeoutRef.current = 0;
        commitLiveRenderScale();
      }, WHEEL_COMMIT_MS);
    };

    const rememberTapStart = (point: Point) => {
      tapStartRef.current = point;
      tapMovedRef.current = false;
    };

    const markTapMovedIfNeeded = (point: Point) => {
      const start = tapStartRef.current;
      if (!start || tapMovedRef.current) {
        return;
      }
      if (Math.hypot(point.x - start.x, point.y - start.y) > TAP_MOVE_PX) {
        tapMovedRef.current = true;
        lastTapRef.current = null;
        cancelScheduledSingleTap();
      }
    };

    const finishTap = (point: Point) => {
      if (
        !tapStartRef.current
        || lockPageGesturesRef.current
        || pinchOccurredRef.current
        || tapMovedRef.current
      ) {
        lastTapRef.current = null;
        pinchOccurredRef.current = false;
        tapStartRef.current = null;
        return;
      }

      const now = performance.now();
      const lastTap = lastTapRef.current;
      if (
        lastTap &&
        now - lastTap.time <= DOUBLE_TAP_MS &&
        Math.hypot(point.x - lastTap.point.x, point.y - lastTap.point.y) <= DOUBLE_TAP_DISTANCE_PX
      ) {
        cancelScheduledSingleTap();
        lastTapRef.current = null;
        tapStartRef.current = null;
        onDoubleTapRef.current?.();
        return;
      }

      lastTapRef.current = { point, time: now };
      tapStartRef.current = null;
      cancelScheduledSingleTap();
      singleTapTimeoutRef.current = window.setTimeout(() => {
        singleTapTimeoutRef.current = 0;
        onSingleTapRef.current?.(point);
      }, SINGLE_TAP_DELAY_MS);
    };

    const beginPinch = (touches: TouchList) => {
      clearWheelCommitTimeout();
      const first = touches[0];
      const second = touches[1];
      if (!first || !second) {
        return;
      }
      const a = pointFromTouch(first);
      const b = pointFromTouch(second);
      sessionRef.current = {
        kind: 'pinch',
        initialDistance: touchDistance(a, b),
        initialScale: liveScaleRef.current,
        initialPan: panRef.current,
        initialCenter: touchCenter(a, b),
        initialScroll: { x: viewport.scrollLeft, y: viewport.scrollTop },
        contentOrigin: measureContentOrigin() ?? viewportCenter(),
        lastCenterDelta: { x: 0, y: 0 },
      };
      wheelAnchorRef.current = null;
      setIsGesturing(true);
      pinchOccurredRef.current = true;
      tapMovedRef.current = true;
      lastTapRef.current = null;
      cancelScheduledSingleTap();
    };

    const applyPinch = (touches: TouchList) => {
      const session = sessionRef.current;
      if (!session || session.kind !== 'pinch') {
        return;
      }
      const first = touches[0];
      const second = touches[1];
      if (!first || !second) {
        return;
      }

      const a = pointFromTouch(first);
      const b = pointFromTouch(second);
      const newScale = computeTouchPinchScale(
        session.initialScale,
        touchDistance(a, b),
        session.initialDistance,
      );
      const ratio = session.initialScale > 0 ? newScale / session.initialScale : 1;
      const focal = touchCenter(a, b);
      const centerDelta = {
        x: focal.x - session.initialCenter.x,
        y: focal.y - session.initialCenter.y,
      };
      session.lastCenterDelta = centerDelta;

      if (navigationRef.current === 'horizontal') {
        const scaledPan = adjustPanForPinch({
          pan: session.initialPan,
          viewportCenter: session.contentOrigin,
          focal: session.initialCenter,
          scaleRatio: ratio,
        });
        pendingPinchApplyRef.current = () => {
          applyClampedPan({
            x: scaledPan.x + centerDelta.x,
            y: scaledPan.y + centerDelta.y,
          });
        };
      } else {
        const rect = viewport.getBoundingClientRect();
        const nextScroll = adjustScrollForPinch(
          session.initialScroll,
          {
            x: session.initialCenter.x - rect.left,
            y: session.initialCenter.y - rect.top,
          },
          ratio,
        );
        pendingPinchApplyRef.current = () => {
          viewport.scrollLeft = nextScroll.x - centerDelta.x;
          viewport.scrollTop = nextScroll.y - centerDelta.y;
        };
      }

      previewLiveScale(newScale);
    };

    const beginTouchPan = (touch: Touch) => {
      sessionRef.current = {
        kind: 'pan',
        start: pointFromTouch(touch),
        initialPan: panRef.current,
        initialScroll: { x: viewport.scrollLeft, y: viewport.scrollTop },
      };
      setIsGesturing(true);
    };

    const stopFling = () => {
      if (flingFrameRef.current) {
        cancelAnimationFrame(flingFrameRef.current);
        flingFrameRef.current = 0;
      }
    };

    const startFling = (scroll: TouchScrollSession) => {
      const now = performance.now();
      const recent = scroll.samples.filter((s) => now - s.t <= FLING_SAMPLE_WINDOW_MS);
      const first = recent[0];
      const last = recent[recent.length - 1];
      if (!first || !last || last.t - first.t < 8) {
        return;
      }
      const dt = last.t - first.t;
      // Finger moving up scrolls content down, hence the sign flip.
      let vx = -(last.x - first.x) / dt;
      let vy = -(last.y - first.y) / dt;
      const speed = Math.hypot(vx, vy);
      if (speed < FLING_MIN_VELOCITY) {
        return;
      }
      if (speed > FLING_MAX_VELOCITY) {
        vx *= FLING_MAX_VELOCITY / speed;
        vy *= FLING_MAX_VELOCITY / speed;
      }
      let prev = now;
      const step = (t: number) => {
        const elapsed = Math.max(0, t - prev);
        prev = t;
        const decay = Math.exp(-elapsed / FLING_TIME_CONSTANT_MS);
        // Distance covered this frame under exponential decay.
        const factor = FLING_TIME_CONSTANT_MS * (1 - decay);
        const beforeX = viewport.scrollLeft;
        const beforeY = viewport.scrollTop;
        viewport.scrollLeft = beforeX + vx * factor;
        viewport.scrollTop = beforeY + vy * factor;
        vx *= decay;
        vy *= decay;
        const stuck =
          viewport.scrollLeft === beforeX && viewport.scrollTop === beforeY && elapsed > 0;
        if (Math.hypot(vx, vy) < FLING_MIN_VELOCITY || stuck) {
          flingFrameRef.current = 0;
          return;
        }
        flingFrameRef.current = requestAnimationFrame(step);
      };
      flingFrameRef.current = requestAnimationFrame(step);
    };

    const onTouchStart = (event: TouchEvent) => {
      stopFling();
      touchScrollRef.current = null;
      if (event.touches.length >= 2) {
        event.preventDefault();
        event.stopPropagation();
        beginPinch(event.touches);
        return;
      }

      if (isInteractiveTarget(event.target)) {
        tapStartRef.current = null;
        tapMovedRef.current = false;
        lastTapRef.current = null;
        cancelScheduledSingleTap();
        return;
      }

      if (event.touches[0]) {
        rememberTapStart(pointFromTouch(event.touches[0]));
      }

      const zoomed = isScaleZoomed(liveScaleRef.current, fitScaleRef.current);
      if (
        event.touches.length === 1 &&
        zoomed &&
        !lockPageGesturesRef.current &&
        navigationRef.current === 'horizontal' &&
        event.touches[0]
      ) {
        beginTouchPan(event.touches[0]);
        return;
      }

      const touch = event.touches[0];
      if (
        event.touches.length === 1 &&
        touch &&
        !lockPageGesturesRef.current &&
        navigationRef.current !== 'horizontal' &&
        !(lineSteppingRef.current && !zoomed)
      ) {
        touchScrollRef.current = {
          touchId: touch.identifier,
          start: { x: touch.clientX, y: touch.clientY },
          initialScroll: { x: viewport.scrollLeft, y: viewport.scrollTop },
          samples: [{ t: performance.now(), x: touch.clientX, y: touch.clientY }],
        };
      }
    };

    const onTouchMove = (event: TouchEvent) => {
      if (event.touches[0]) {
        markTapMovedIfNeeded(pointFromTouch(event.touches[0]));
      }

      const scroll = touchScrollRef.current;
      const scrollTouch = event.touches[0];
      if (
        scroll &&
        !sessionRef.current &&
        event.touches.length === 1 &&
        scrollTouch &&
        scrollTouch.identifier === scroll.touchId
      ) {
        if (event.cancelable) {
          event.preventDefault();
        }
        const now = performance.now();
        scroll.samples.push({ t: now, x: scrollTouch.clientX, y: scrollTouch.clientY });
        while (scroll.samples.length > 2 && now - scroll.samples[0]!.t > FLING_SAMPLE_WINDOW_MS) {
          scroll.samples.shift();
        }
        viewport.scrollLeft = scroll.initialScroll.x - (scrollTouch.clientX - scroll.start.x);
        viewport.scrollTop = scroll.initialScroll.y - (scrollTouch.clientY - scroll.start.y);
        return;
      }

      const session = sessionRef.current;
      if (!session) {
        return;
      }

      if (session.kind === 'pinch' && event.touches.length >= 2) {
        event.preventDefault();
        event.stopPropagation();
        applyPinch(event.touches);
        return;
      }

      if (session.kind === 'pan' && event.touches.length === 1 && event.touches[0]) {
        event.preventDefault();
        event.stopPropagation();
        const current = pointFromTouch(event.touches[0]);
        applyClampedPan({
          x: session.initialPan.x + (current.x - session.start.x),
          y: session.initialPan.y + (current.y - session.start.y),
        });
      }
    };

    const onTouchEnd = (event: TouchEvent) => {
      const scroll = touchScrollRef.current;
      touchScrollRef.current = null;
      if (scroll && !sessionRef.current && event.touches.length === 0 && event.type === 'touchend') {
        startFling(scroll);
      }

      if (event.touches.length >= 2) {
        event.preventDefault();
        event.stopPropagation();
        beginPinch(event.touches);
        return;
      }

      const endedPinch = sessionRef.current?.kind === 'pinch';

      if (sessionRef.current) {
        event.stopPropagation();
      }

      if (endedPinch) {
        commitLiveRenderScale();
      }

      if (
        event.touches.length === 1 &&
        event.touches[0] &&
        isScaleZoomed(liveScaleRef.current, fitScaleRef.current) &&
        !lockPageGesturesRef.current &&
        navigationRef.current === 'horizontal'
      ) {
        beginTouchPan(event.touches[0]);
        return;
      }

      const ended = event.changedTouches[0];
      sessionRef.current = null;
      setIsGesturing(false);

      if (event.touches.length === 0 && ended) {
        if (isInteractiveTarget(event.target)) {
          tapStartRef.current = null;
          lastTapRef.current = null;
          cancelScheduledSingleTap();
          return;
        }
        finishTap(pointFromTouch(ended));
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || event.button !== 0) {
        return;
      }
      if (
        event.target instanceof Element &&
        event.target.closest('button, select, input, textarea, a')
      ) {
        return;
      }

      rememberTapStart({ x: event.clientX, y: event.clientY });

      if (lockPageGesturesRef.current) {
        return;
      }
      if (!isScaleZoomed(liveScaleRef.current, fitScaleRef.current)) {
        return;
      }

      sessionRef.current = {
        kind: 'pan',
        pointerId: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        initialPan: panRef.current,
        initialScroll: { x: viewport.scrollLeft, y: viewport.scrollTop },
      };
      viewport.setPointerCapture(event.pointerId);
      setIsGesturing(true);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') {
        markTapMovedIfNeeded({ x: event.clientX, y: event.clientY });
      }

      const session = sessionRef.current;
      if (!session || session.kind !== 'pan' || session.pointerId !== event.pointerId) {
        return;
      }

      const deltaX = event.clientX - session.start.x;
      const deltaY = event.clientY - session.start.y;

      if (navigationRef.current === 'horizontal') {
        applyClampedPan({
          x: session.initialPan.x + deltaX,
          y: session.initialPan.y + deltaY,
        });
        return;
      }

      viewport.scrollLeft = session.initialScroll.x - deltaX;
      viewport.scrollTop = session.initialScroll.y - deltaY;
    };

    const onPointerUp = (event: PointerEvent) => {
      const session = sessionRef.current;
      if (session?.kind === 'pan' && session.pointerId === event.pointerId) {
        sessionRef.current = null;
        setIsGesturing(false);
        if (viewport.hasPointerCapture(event.pointerId)) {
          viewport.releasePointerCapture(event.pointerId);
        }
      }

      if (event.pointerType !== 'touch' && event.button === 0) {
        if (isInteractiveTarget(event.target)) {
          tapStartRef.current = null;
          lastTapRef.current = null;
          cancelScheduledSingleTap();
          return;
        }
        finishTap({ x: event.clientX, y: event.clientY });
      }
    };

    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }
      event.preventDefault();

      const currentScale = liveScaleRef.current;
      const newScale = clampScale(currentScale * Math.exp(-event.deltaY * 0.01));
      if (newScale === currentScale) {
        return;
      }

      const ratio = currentScale > 0 ? newScale / currentScale : 1;
      const focal = { x: event.clientX, y: event.clientY };
      const rect = viewport.getBoundingClientRect();
      const focalInContainer = {
        x: focal.x - rect.left,
        y: focal.y - rect.top,
      };

      if (navigationRef.current !== 'horizontal' && !wheelAnchorRef.current) {
        wheelAnchorRef.current = {
          scroll: { x: viewport.scrollLeft, y: viewport.scrollTop },
          scale: currentScale,
          focalInContainer,
        };
      } else if (wheelAnchorRef.current) {
        wheelAnchorRef.current.focalInContainer = focalInContainer;
      }

      previewLiveScale(newScale);

      if (navigationRef.current === 'horizontal') {
        applyClampedPan(
          adjustPanForPinch({
            pan: panRef.current,
            viewportCenter: measureContentOrigin() ?? viewportCenter(),
            focal,
            scaleRatio: ratio,
          }),
        );
      } else {
        const nextScroll = adjustScrollForPinch(
          { x: viewport.scrollLeft, y: viewport.scrollTop },
          focalInContainer,
          ratio,
        );
        viewport.scrollLeft = nextScroll.x;
        viewport.scrollTop = nextScroll.y;
      }

      scheduleWheelCommit();
    };

    viewport.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
    viewport.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    viewport.addEventListener('touchend', onTouchEnd, { capture: true });
    viewport.addEventListener('touchcancel', onTouchEnd, { capture: true });
    viewport.addEventListener('pointerdown', onPointerDown);
    viewport.addEventListener('pointermove', onPointerMove);
    viewport.addEventListener('pointerup', onPointerUp);
    viewport.addEventListener('pointercancel', onPointerUp);
    viewport.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      stopFling();
      touchScrollRef.current = null;
      cancelScheduledSingleTap();
      clearWheelCommitTimeout();
      if (ratioFrameRef.current) {
        cancelAnimationFrame(ratioFrameRef.current);
        ratioFrameRef.current = 0;
      }
      pendingPinchApplyRef.current = null;
      viewport.removeEventListener('touchstart', onTouchStart, true);
      viewport.removeEventListener('touchmove', onTouchMove, true);
      viewport.removeEventListener('touchend', onTouchEnd, true);
      viewport.removeEventListener('touchcancel', onTouchEnd, true);
      viewport.removeEventListener('pointerdown', onPointerDown);
      viewport.removeEventListener('pointermove', onPointerMove);
      viewport.removeEventListener('pointerup', onPointerUp);
      viewport.removeEventListener('pointercancel', onPointerUp);
      viewport.removeEventListener('wheel', onWheel);
    };
  }, [
    applyClampedPan,
    commitLiveRenderScale,
    enabled,
    measureContentOrigin,
    navigation,
    previewLiveScale,
    scheduleVisualRatioUpdate,
    viewportRef,
  ]);

  return {
    pan,
    isGesturing,
    isZoomed,
    displayScale,
    visualScaleRatio,
    resetPan,
  };
}

