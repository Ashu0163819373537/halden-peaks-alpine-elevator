import React, { useEffect, useState } from 'react';
import { DASH_STOPS, NAV_ITEMS, SCENE_TAGS, TIMELINE_TICKS } from '../utils/rideData';
import type { UIState } from '../utils/rideMath';

export type DrawerKind = 'menu' | 'book' | 'plans' | 'tour' | null;

interface RollingSlotProps {
  value: string;
  className?: string;
}

const RollingSlot: React.FC<RollingSlotProps> = ({ value, className }) => {
  const [prevText, setPrevText] = useState<string | null>(null);
  const [curText, setCurText] = useState(value);
  const [seq, setSeq] = useState(0);

  useEffect(() => {
    if (value === curText) return;
    setPrevText(curText);
    setCurText(value);
    setSeq((n) => n + 1);
    const timer = window.setTimeout(() => {
      setPrevText(null);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [value, curText]);

  return (
    <>
      {prevText !== null && (
        <span key={`exit-${seq}`} className={`${className ?? ''} slot-exit`.trim()}>
          {prevText}
        </span>
      )}
      <span key={`cur-${seq}`} className={`${className ?? ''} slot-cur`.trim()}>
        {curText}
      </span>
    </>
  );
};

interface OverlayUIProps {
  ui: UIState;
  heroInRef: React.RefObject<HTMLDivElement | null>;
  tagRefs: React.MutableRefObject<(HTMLDivElement | null)[]>;
  onJumpToTime: (t: number) => void;
  onOpenDrawer: (kind: DrawerKind) => void;
}

export const OverlayUI: React.FC<OverlayUIProps> = ({
  ui,
  heroInRef,
  tagRefs,
  onJumpToTime,
  onOpenDrawer,
}) => {
  const [lang, setLang] = useState<'EN' | 'DE' | 'FR'>('EN');

  const cycleLang = () => {
    setLang((prev) => (prev === 'EN' ? 'DE' : prev === 'DE' ? 'FR' : 'EN'));
  };

  return (
    <div id="ui">
      {/* Util row */}
      <div className="util ld">
        <span>Luxury Alpine Living</span>
        <div className="ic">
          <button
            type="button"
            aria-label="Search residences"
            onClick={() => onOpenDrawer('plans')}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="6" />
              <path d="M13 13l5 5" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Private client portal"
            onClick={() => onOpenDrawer('book')}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="10" cy="6.5" r="3.5" />
              <path d="M3 18c1-4 4-6 7-6s6 2 7 6" />
            </svg>
          </button>
          <button
            type="button"
            className="lang"
            aria-label={`Language: ${lang}`}
            onClick={cycleLang}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="10" cy="10" r="8" />
              <path d="M2 10h16M10 2c3 3 3 13 0 16M10 2c-3 3-3 13 0 16" />
            </svg>
            <span>{lang}</span>
            <svg className="chev" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M4 7l6 6 6-6" />
            </svg>
          </button>
        </div>
      </div>

      {/* Main Navigation */}
      <nav className="main ld" aria-label="Primary navigation">
        <a
          href="#top"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            onJumpToTime(0);
          }}
        >
          <b>HALDEN PEAKS</b>
        </a>

        <div className="links">
          {NAV_ITEMS.map((item, idx) => (
            <button
              key={item.label}
              type="button"
              className={idx === ui.activeNavIndex ? 'on' : undefined}
              onClick={() => onJumpToTime(item.targetT)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="book"
          onClick={() => onOpenDrawer('book')}
        >
          BOOK A VIEWING
        </button>

        <button
          type="button"
          className="burger"
          aria-label="Menu"
          onClick={() => onOpenDrawer('menu')}
        >
          <i />
          <i />
          <i />
        </button>
      </nav>

      {/* Hero copy */}
      <div className="hero">
        <div id="heroIn" className="ld" ref={heroInRef}>
          <div className="eyebrow">Upper Valley</div>
          <h1 className="h1">LIVE ABOVE THE PINES.</h1>
        </div>
      </div>

      {/* Left dots */}
      <div className="dots" aria-label="Chapter markers">
        <button
          type="button"
          className={ui.activeDot === 0 ? 'on' : undefined}
          aria-label="Jump to residences"
          onClick={() => onJumpToTime(6.1)}
        />
        <button
          type="button"
          className={ui.activeDot === 1 ? 'on' : undefined}
          aria-label="Jump to hero"
          onClick={() => onJumpToTime(0)}
        />
        <button
          type="button"
          className={ui.activeDot === 2 ? 'on' : undefined}
          aria-label="Jump to summit"
          onClick={() => onJumpToTime(10)}
        />
      </div>

      {/* Explore CTA */}
      <button
        type="button"
        className={`explore${ui.exploreShow ? '' : ' hide-exp'}`}
        onClick={() => onJumpToTime(6.12)}
      >
        EXPLORE THE CHALETS
      </button>

      {/* Altitude rail */}
      <div className="rail ld" aria-hidden="true">
        <div className="top">{ui.railTopNum}</div>
        <div className="line" />
        <div className="word">ALTITUDE</div>
        <div className="dot" />
        <div id="railLab" className="lab">
          <RollingSlot value={ui.railLabel} className={ui.railLabelSmall ? 'small' : undefined} />
        </div>
        <div id="stat" className={`stat${ui.statShow ? ' show' : ''}`}>
          245 m²
          <small>INTERIOR</small>
        </div>
      </div>

      {/* Floor counter */}
      <div
        id="counter"
        className={`counter ld${ui.counterBigOn ? ' big-on' : ''}`}
        aria-live="polite"
        data-testid="floor-counter"
      >
        <div id="cSm" className="sm">
          <RollingSlot value={ui.counterSmall} />
        </div>
        <div className="big">
          <span id="cWord" className="bigword">
            {ui.counterWord}
          </span>
          <span id="cNum" className="num">
            <RollingSlot value={ui.counterNum} />
          </span>
        </div>
      </div>

      {/* Bottom captions */}
      <div id="info" className={`info${ui.infoShow ? ' show' : ''}`}>
        <svg viewBox="0 0 10 14" aria-hidden="true">
          <path d="M8 1L2 7l6 6" />
        </svg>
        <span id="infoT">{ui.infoText}</span>
      </div>

      <div id="dashes" className={`dashes${ui.dashesShow ? ' show' : ''}`} aria-label="Scene navigation">
        {DASH_STOPS.map((stop, idx) => (
          <button
            key={stop.label}
            type="button"
            className={idx === ui.dashActiveIndex ? 'on' : undefined}
            aria-label={`Jump to ${stop.label}`}
            onClick={() => onJumpToTime(stop.targetT)}
          >
            <i />
          </button>
        ))}
      </div>

      <div id="resi" className={`resi${ui.resiShow ? ' show' : ''}`}>
        THREE-BEDROOM RESIDENCE
      </div>

      {/* Golden-hour timeline */}
      <div id="tl" className={`tl${ui.timelineShow ? ' show' : ''}`} aria-label="Golden hour light timeline">
        <div className="ln" />
        {TIMELINE_TICKS.map((tick) => (
          <React.Fragment key={tick.label}>
            <div className="tk" style={{ left: `${tick.pct}%` }} />
            <div className="tt" style={{ left: `${tick.pct}%` }}>
              {tick.label}
            </div>
          </React.Fragment>
        ))}
        <div id="now" style={{ left: `${ui.timelineProgress * 100}%` }}>
          {ui.timelineClock}
        </div>
        <div id="scrub" style={{ left: `${ui.timelineProgress * 100}%` }} />
      </div>

      {/* Scene tags */}
      {SCENE_TAGS.map((tag, idx) => (
        <div
          key={tag.id}
          className="tag"
          data-k={tag.k}
          data-u={tag.u}
          data-v={tag.v}
          data-in={tag.inT}
          data-out={tag.outT}
          ref={(el) => {
            tagRefs.current[idx] = el;
          }}
        >
          <span>{tag.text}</span>
          <i />
          <b />
        </div>
      ))}

      {/* Finale */}
      <div id="finale" className={ui.finaleOn ? 'fin-on' : undefined} data-testid="finale-section">
        <div className="fin">
          <div className="eyebrow fx">Summit Level</div>
          <h2 className="h1 fx">
            WAKE ABOVE
            <br />
            THE CLOUDS.
          </h2>
          <p className="fx">Forty-eight floors of timber, glass and alpine light.</p>
          <button type="button" className="pv fx" onClick={() => onOpenDrawer('book')}>
            BOOK A PRIVATE VIEWING
          </button>
        </div>

        <div className="fcta fx">
          <button type="button" className="solid" onClick={() => onJumpToTime(6.12)}>
            EXPLORE THE CHALETS
          </button>
          <button type="button" className="ghost" onClick={() => onOpenDrawer('tour')}>
            VIRTUAL TOUR
          </button>
        </div>
      </div>

      {/* Round floor-plans button */}
      <button
        type="button"
        className="round ld"
        aria-label="Floor plans"
        onClick={() => onOpenDrawer('plans')}
      >
        <i />
        <i />
        <i />
      </button>
    </div>
  );
};
