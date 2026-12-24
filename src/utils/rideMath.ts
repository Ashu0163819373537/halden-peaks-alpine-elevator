import { FLIGHT_FADE_START, FLIGHT_HOLD_END, FLIGHT_SPANS, IMG_AR, LAYER_KEYS, T_END } from './rideData';

export interface CoverSize {
  iw: number;
  ih: number;
}

export interface LayerState {
  opacity: number;
  scale: number;
  panX: number;
  panY: number;
  tx: number;
  ty: number;
  visible: boolean;
}

export interface FlightState {
  active: boolean;
  clipIndex: number;
  progress: number;
  isHold: boolean;
  opacity: number;
}

export interface UIState {
  heroOpacity: number;
  heroVisible: boolean;
  activeDot: number;
  activeNavIndex: number;
  railTopNum: string;
  railLabel: string;
  railLabelSmall: boolean;
  railDotPct: number;
  statShow: boolean;
  counterSmall: string;
  counterBigOn: boolean;
  counterWord: string;
  counterNum: string;
  infoText: string;
  infoShow: boolean;
  dashesShow: boolean;
  dashActiveIndex: number;
  resiShow: boolean;
  timelineShow: boolean;
  timelineProgress: number;
  timelineClock: string;
  finaleOn: boolean;
  traceOpacity: number;
  traceScaleY: number;
  exploreShow: boolean;
  stageScene: string;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function easeInOutQuad(x: number): number {
  const c = clamp(x, 0, 1);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

export function scrollToTime(scrollY: number, scrollHeight: number, innerHeight: number): number {
  const scrollable = Math.max(1, (scrollHeight - innerHeight) * 0.96);
  return clamp((scrollY / scrollable) * T_END, 0, T_END);
}

export function timeToScroll(t: number, scrollHeight: number, innerHeight: number): number {
  const scrollable = Math.max(0, (scrollHeight - innerHeight) * 0.96);
  return (clamp(t, 0, T_END) / T_END) * scrollable;
}

export function computeCoverSize(width: number, height: number, imgAr: number = IMG_AR): CoverSize {
  const W = Math.max(1, width);
  const H = Math.max(1, height);
  if (W / H > imgAr) {
    return {
      iw: Math.ceil(W),
      ih: Math.ceil(W / imgAr),
    };
  }
  return {
    iw: Math.ceil(H * imgAr),
    ih: Math.ceil(H),
  };
}

export function evalLayerState(k: number, t: number, width: number, height: number): LayerState {
  const keys = LAYER_KEYS[k];
  const W = Math.max(1, width);
  const H = Math.max(1, height);
  const { iw, ih } = computeCoverSize(W, H, IMG_AR);

  if (!keys || keys.length === 0) {
    return { opacity: 0, scale: 1, panX: 0, panY: 0, tx: 0, ty: 0, visible: false };
  }

  let opacity = 0;
  let scale = 1;
  let panX = 0;
  let panY = 0;

  const first = keys[0];
  const last = keys[keys.length - 1];

  if (t <= first[0]) {
    opacity = first[0] === 0 ? first[1] : 0;
    scale = first[2];
    panX = first[3];
    panY = first[4];
  } else if (t >= last[0]) {
    opacity = last[0] === T_END ? last[1] : 0;
    scale = last[2];
    panX = last[3];
    panY = last[4];
  } else {
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i];
      const b = keys[i + 1];
      if (t >= a[0] && t <= b[0]) {
        const span = Math.max(1e-6, b[0] - a[0]);
        const p = easeInOutQuad((t - a[0]) / span);
        opacity = a[1] + (b[1] - a[1]) * p;
        scale = a[2] + (b[2] - a[2]) * p;
        panX = a[3] + (b[3] - a[3]) * p;
        panY = a[4] + (b[4] - a[4]) * p;
        break;
      }
    }
  }

  // Night-still focus: keep tower framed on portrait and wide screens
  if (k === 6 && iw * scale > 1.3 * W) {
    const f = W / H < 0.6 ? 0.7 : 0.645;
    panX += ((0.5 - f) * iw * scale) / W;
  }

  const maxPanX = Math.max(0, (iw * scale - W) / 2 / W);
  const maxPanY = Math.max(0, (ih * scale - H) / 2 / H);
  panX = clamp(panX, -maxPanX, maxPanX);
  panY = clamp(panY, -maxPanY, maxPanY);

  return {
    opacity,
    scale,
    panX,
    panY,
    tx: panX * W,
    ty: panY * H,
    visible: opacity > 0.001,
  };
}

export function evalFlightState(t: number): FlightState {
  if (t < FLIGHT_SPANS[0][0] || t > FLIGHT_HOLD_END) {
    return { active: false, clipIndex: -1, progress: 0, isHold: false, opacity: 0 };
  }

  let clipIndex = 0;
  let progress = 0;
  let isHold = false;

  for (let i = 0; i < FLIGHT_SPANS.length; i++) {
    const [start, end] = FLIGHT_SPANS[i];
    const nextStart = i < FLIGHT_SPANS.length - 1 ? FLIGHT_SPANS[i + 1][0] : FLIGHT_HOLD_END + 0.001;
    if (t >= start && t <= end) {
      clipIndex = i;
      progress = clamp((t - start) / (end - start), 0, 1);
      isHold = false;
      break;
    }
    if (t > end && t < nextStart) {
      clipIndex = i;
      progress = 1;
      isHold = true;
      break;
    }
  }

  const opacity = t <= FLIGHT_FADE_START ? 1 : clamp(1 - (t - FLIGHT_FADE_START) / (FLIGHT_HOLD_END - FLIGHT_FADE_START), 0, 1);
  return {
    active: opacity > 0.001,
    clipIndex,
    progress,
    isHold,
    opacity,
  };
}

export function projectTagPoint(
  u: number,
  v: number,
  layer: LayerState,
  width: number,
  height: number
): { x: number; y: number } {
  const { iw, ih } = computeCoverSize(width, height, IMG_AR);
  const localX = (u - 0.5) * iw;
  const localY = (v - 0.5) * ih;
  return {
    x: width / 2 + layer.tx + localX * layer.scale,
    y: height / 2 + layer.ty + localY * layer.scale,
  };
}

export function formatMinutesAsClock(totalMinutes: number): string {
  const clamped = Math.round(clamp(totalMinutes, 0, 24 * 60 - 1));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function evalUIState(t: number): UIState {
  // Hero fades out smoothly between 0.15 and 0.85
  const heroOpacity = t <= 0.15 ? 1 : clamp(1 - (t - 0.15) / 0.7, 0, 1);
  const heroVisible = heroOpacity > 0.01;
  const exploreShow = t < 1.1;

  // Stage scene label for accessibility & testing attributes
  let stageScene = 'hero';
  if (t >= 9.05) stageScene = 'finale';
  else if (t >= 8.35) stageScene = 'rooftop';
  else if (t >= 6.8) stageScene = 'penthouse';
  else if (t >= 4.6) stageScene = 'residence';
  else if (t >= 3.3) stageScene = 'lobby';
  else if (t >= 1.85) stageScene = 'entrance';

  // Left vertical dots (3 dots, middle active at hero)
  let activeDot = 1;
  if (t >= 8.5) activeDot = 2;
  else if (t >= 3.2 && t < 6.4) activeDot = 0;

  // Nav active underline
  let activeNavIndex = 0;
  if (t >= 8.4) activeNavIndex = 3; // Location
  else if (t >= 6.8) activeNavIndex = 4; // Gallery
  else if (t >= 4.6) activeNavIndex = 2; // Architecture
  else if (t >= 2.8) activeNavIndex = 1; // Amenities
  else activeNavIndex = 0; // Chalets

  // Floor counter climbing smoothly during lobby -> L32 -> L48 -> Roof
  let counterSmall = 'HALDEN VALLEY';
  let counterBigOn = false;
  let counterWord = 'FLOOR';
  let counterNum = '01';

  if (t < 1.75) {
    counterSmall = 'UPPER VALLEY · 1,840 M';
    counterBigOn = false;
    counterWord = 'FLOOR';
    counterNum = '01';
  } else if (t < 3.1) {
    counterSmall = 'ARRIVAL CANOPY';
    counterBigOn = true;
    counterWord = 'LEVEL';
    counterNum = '01';
  } else if (t < 4.35) {
    counterSmall = 'DOUBLE-HEIGHT LOBBY';
    counterBigOn = true;
    counterWord = 'LEVEL';
    counterNum = '02';
  } else if (t < 5.75) {
    const p = easeInOutQuad((t - 4.35) / 1.4);
    const fl = Math.round(2 + p * 30);
    counterSmall = 'EXPRESS ASCENT';
    counterBigOn = true;
    counterWord = 'FLOOR';
    counterNum = String(fl).padStart(2, '0');
  } else if (t < 6.45) {
    counterSmall = 'RESIDENCE SUITE';
    counterBigOn = true;
    counterWord = 'FLOOR';
    counterNum = '32';
  } else if (t < 7.5) {
    const p = easeInOutQuad((t - 6.45) / 1.05);
    const fl = Math.round(32 + p * 16);
    counterSmall = 'SUNSET ASCENT';
    counterBigOn = true;
    counterWord = 'FLOOR';
    counterNum = String(fl).padStart(2, '0');
  } else if (t < 8.15) {
    counterSmall = 'PANORAMIC PENTHOUSE';
    counterBigOn = true;
    counterWord = 'FLOOR';
    counterNum = '48';
  } else if (t < 9.15) {
    counterSmall = 'ROOFTOP DECK';
    counterBigOn = true;
    counterWord = 'LEVEL';
    counterNum = '50';
  } else {
    counterSmall = 'SUMMIT LEVEL';
    counterBigOn = true;
    counterWord = 'FLOOR';
    counterNum = '48';
  }

  // Right altitude rail
  let railTopNum = '02';
  let railLabel = 'VALLEY';
  let railLabelSmall = true;
  let railDotPct = 51.3;

  if (t < 1.8) {
    railTopNum = '02';
    railLabel = '1,840 M';
    railLabelSmall = false;
  } else if (t < 3.15) {
    railTopNum = '01';
    railLabel = 'ARRIVAL';
    railLabelSmall = true;
  } else if (t < 4.35) {
    railTopNum = '02';
    railLabel = 'LOBBY';
    railLabelSmall = true;
  } else if (t < 6.5) {
    railTopNum = '32';
    railLabel = 'LEVEL 32';
    railLabelSmall = true;
  } else if (t < 8.2) {
    railTopNum = '48';
    railLabel = 'PENTHOUSE';
    railLabelSmall = true;
  } else if (t < 9.15) {
    railTopNum = '50';
    railLabel = 'ROOFTOP';
    railLabelSmall = true;
  } else {
    railTopNum = '48';
    railLabel = 'SUMMIT';
    railLabelSmall = true;
  }

  const statShow = t >= 5.65 && t <= 6.75;

  // Bottom-right subtle info caption
  let infoText = '';
  let infoShow = false;
  if (t >= 2.0 && t <= 2.9) {
    infoText = 'HEATED ARRIVAL COURT';
    infoShow = true;
  } else if (t >= 3.45 && t <= 4.35) {
    infoText = '24-HOUR CONCIERGE';
    infoShow = true;
  } else if (t >= 8.45 && t <= 9.1) {
    infoText = 'HEATED INFINITY POOL';
    infoShow = true;
  }

  // Bottom-center 5 dashes (hidden while golden-hour timeline occupies the center)
  const dashesShow = (t >= 1.8 && t < 6.55) || (t >= 8.25 && t < 9.15);
  let dashActiveIndex = 0;
  if (t >= 8.2) dashActiveIndex = 4;
  else if (t >= 6.45) dashActiveIndex = 3;
  else if (t >= 4.5) dashActiveIndex = 2;
  else if (t >= 3.15) dashActiveIndex = 1;
  else dashActiveIndex = 0;

  // Residence caption at L32
  const resiShow = t >= 5.6 && t <= 6.7;

  // Golden-hour timeline at penthouse L48 (16:00 .. 20:30 = 960 .. 1230 min)
  const timelineShow = t >= 6.55 && t <= 8.25;
  const timelineProgress = clamp((t - 6.6) / (8.15 - 6.6), 0, 1);
  const timelineClock = formatMinutesAsClock(16 * 60 + timelineProgress * (4.5 * 60));

  // Night finale text reveal & tower edge light line (#trace)
  const finaleOn = t >= 9.18;
  const traceProgress = clamp((t - 9.18) / 0.72, 0, 1);
  const traceScaleY = easeInOutQuad(traceProgress);
  const traceOpacity = t < 9.15 ? 0 : clamp((t - 9.15) / 0.28, 0, 1);

  return {
    heroOpacity,
    heroVisible,
    activeDot,
    activeNavIndex,
    railTopNum,
    railLabel,
    railLabelSmall,
    railDotPct,
    statShow,
    counterSmall,
    counterBigOn,
    counterWord,
    counterNum,
    infoText,
    infoShow,
    dashesShow,
    dashActiveIndex,
    resiShow,
    timelineShow,
    timelineProgress,
    timelineClock,
    finaleOn,
    traceOpacity,
    traceScaleY,
    exploreShow,
    stageScene,
  };
}
