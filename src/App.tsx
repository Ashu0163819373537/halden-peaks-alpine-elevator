import { useCallback, useEffect, useRef, useState } from 'react';
import { BrandDrawer } from './components/BrandDrawer';
import { OverlayUI, type DrawerKind } from './components/OverlayUI';
import { Stage } from './components/Stage';
import { FlightCache } from './utils/flightCache';
import { IMG_AR, SCENE_TAGS } from './utils/rideData';
import {
  computeCoverSize,
  evalFlightState,
  evalLayerState,
  evalUIState,
  projectTagPoint,
  scrollToTime,
  timeToScroll,
  type UIState,
} from './utils/rideMath';

const INITIAL_UI: UIState = evalUIState(0);

export default function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const layerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const traceRef = useRef<HTMLDivElement | null>(null);
  const heroInRef = useRef<HTMLDivElement | null>(null);
  const tagRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [ui, setUI] = useState<UIState>(INITIAL_UI);
  const [drawer, setDrawer] = useState<DrawerKind>(null);

  const curTimeRef = useRef(0);
  const targetTimeRef = useRef(0);
  const uiKeyRef = useRef('');
  const flightCacheRef = useRef<FlightCache | null>(null);

  const applyCoverAndSize = useCallback(() => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const stage = stageRef.current;
    if (stage) {
      const { iw, ih } = computeCoverSize(W, H, IMG_AR);
      stage.style.setProperty('--iw', `${iw}px`);
      stage.style.setProperty('--ih', `${ih}px`);
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
    }
  }, []);

  const renderAt = useCallback((t: number) => {
    const W = window.innerWidth;
    const H = window.innerHeight;

    // 1. Update scene still layers (0..6)
    const layerStates = [];
    for (let k = 0; k < 7; k++) {
      const st = evalLayerState(k, t, W, H);
      layerStates.push(st);
      const el = layerRefs.current[k];
      if (el) {
        el.style.opacity = st.opacity.toFixed(4);
        el.style.transform = `translate3d(${st.tx.toFixed(2)}px, ${st.ty.toFixed(2)}px, 0) scale(${st.scale.toFixed(4)})`;
        el.style.visibility = st.visible ? 'visible' : 'hidden';
      }
    }

    // 2. Update flight canvas from decoded frame cache
    const flight = evalFlightState(t);
    const canvas = canvasRef.current;
    if (canvas) {
      let drewFrame = false;
      if (flight.active && flightCacheRef.current) {
        const frame = flightCacheRef.current.getFrame(flight.clipIndex, flight.progress);
        if (frame) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const cw = canvas.width;
            const ch = canvas.height;
            const bw = frame.bitmap.width;
            const bh = frame.bitmap.height;
            const ar = bw / bh;
            let dw = cw;
            let dh = ch;
            if (cw / ch > ar) {
              dw = cw;
              dh = cw / ar;
            } else {
              dh = ch;
              dw = ch * ar;
            }
            ctx.drawImage(frame.bitmap, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
            drewFrame = true;
          }
        }
      }
      canvas.style.opacity = drewFrame ? flight.opacity.toFixed(4) : '0';
    }

    // 3. Evaluate UI state & update imperative DOM styles
    const nextUI = evalUIState(t);

    if (stageRef.current) {
      stageRef.current.dataset.scene = nextUI.stageScene;
      stageRef.current.dataset.time = t.toFixed(2);
    }

    if (heroInRef.current) {
      heroInRef.current.style.opacity = nextUI.heroOpacity.toFixed(3);
      heroInRef.current.style.transform = `translate3d(0, ${((1 - nextUI.heroOpacity) * -18).toFixed(1)}px, 0)`;
      heroInRef.current.style.visibility = nextUI.heroVisible ? 'visible' : 'hidden';
    }

    // 4. Position night tower light line (#trace) along the lit tower edge on still k=6
    const trace = traceRef.current;
    if (trace) {
      const nightLayer = layerStates[6];
      const anchorBottom = projectTagPoint(0.788, 0.89, nightLayer, W, H);
      const anchorTop = projectTagPoint(0.788, 0.168, nightLayer, W, H);
      const lineH = Math.max(0, anchorBottom.y - anchorTop.y);
      trace.style.left = `${anchorBottom.x.toFixed(1)}px`;
      trace.style.top = `${anchorTop.y.toFixed(1)}px`;
      trace.style.height = `${lineH.toFixed(1)}px`;
      trace.style.opacity = nextUI.traceOpacity.toFixed(3);
      trace.style.transform = `scaleY(${nextUI.traceScaleY.toFixed(4)})`;
    }

    // 5. Pin scene tags to their underlying still points (u, v)
    for (let i = 0; i < SCENE_TAGS.length; i++) {
      const tag = SCENE_TAGS[i];
      const el = tagRefs.current[i];
      if (!el) continue;
      const layer = layerStates[tag.k];
      const pt = projectTagPoint(tag.u, tag.v, layer, W, H);
      el.style.left = `${pt.x.toFixed(1)}px`;
      el.style.top = `${pt.y.toFixed(1)}px`;
      const show = t >= tag.inT && t <= tag.outT;
      if (show) el.classList.add('show');
      else el.classList.remove('show');
    }

    // 6. Commit React UI state only when discrete values change (prevents 60Hz re-renders)
    const key = [
      nextUI.activeDot,
      nextUI.activeNavIndex,
      nextUI.railTopNum,
      nextUI.railLabel,
      nextUI.railLabelSmall ? 1 : 0,
      nextUI.statShow ? 1 : 0,
      nextUI.counterSmall,
      nextUI.counterBigOn ? 1 : 0,
      nextUI.counterWord,
      nextUI.counterNum,
      nextUI.infoText,
      nextUI.infoShow ? 1 : 0,
      nextUI.dashesShow ? 1 : 0,
      nextUI.dashActiveIndex,
      nextUI.resiShow ? 1 : 0,
      nextUI.timelineShow ? 1 : 0,
      nextUI.timelineClock,
      Math.round(nextUI.timelineProgress * 200),
      nextUI.finaleOn ? 1 : 0,
      nextUI.exploreShow ? 1 : 0,
      nextUI.stageScene,
    ].join('|');

    if (key !== uiKeyRef.current) {
      uiKeyRef.current = key;
      setUI(nextUI);
    }
  }, []);

  useEffect(() => {
    applyCoverAndSize();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const syncTargetFromScroll = () => {
      targetTimeRef.current = scrollToTime(
        window.scrollY,
        document.documentElement.scrollHeight,
        window.innerHeight
      );
      if (reducedMotion) {
        curTimeRef.current = targetTimeRef.current;
        renderAt(curTimeRef.current);
      }
    };

    syncTargetFromScroll();
    curTimeRef.current = targetTimeRef.current;
    renderAt(curTimeRef.current);

    // Start background WebCodecs frame decoder cache
    const cache = new FlightCache();
    flightCacheRef.current = cache;
    cache.start();

    let rafId = 0;
    let lastNow = performance.now();
    const tick = (now: number) => {
      const dtFrames = Math.min(4, Math.max(0.25, (now - lastNow) / 16.6667));
      lastNow = now;
      if (!reducedMotion) {
        const diff = targetTimeRef.current - curTimeRef.current;
        if (Math.abs(diff) < 0.0005) {
          curTimeRef.current = targetTimeRef.current;
        } else {
          const factor = 1 - Math.pow(1 - 0.085, dtFrames);
          curTimeRef.current += diff * factor;
        }
      }
      renderAt(curTimeRef.current);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    const onResize = () => {
      applyCoverAndSize();
      syncTargetFromScroll();
      renderAt(curTimeRef.current);
    };

    window.addEventListener('scroll', syncTargetFromScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', syncTargetFromScroll);
      window.removeEventListener('resize', onResize);
      cache.destroy();
      flightCacheRef.current = null;
    };
  }, [applyCoverAndSize, renderAt]);

  const handleJumpToTime = useCallback((t: number) => {
    const y = timeToScroll(t, document.documentElement.scrollHeight, window.innerHeight);
    window.scrollTo({ top: y, behavior: 'smooth' });
  }, []);

  return (
    <main>
      <Stage
        stageRef={stageRef}
        layerRefs={layerRefs}
        canvasRef={canvasRef}
        traceRef={traceRef}
      />
      <OverlayUI
        ui={ui}
        heroInRef={heroInRef}
        tagRefs={tagRefs}
        onJumpToTime={handleJumpToTime}
        onOpenDrawer={setDrawer}
      />
      <div id="scroller" aria-hidden="true" />
      <BrandDrawer
        active={drawer}
        onClose={() => setDrawer(null)}
        onJumpToTime={handleJumpToTime}
      />
    </main>
  );
}
