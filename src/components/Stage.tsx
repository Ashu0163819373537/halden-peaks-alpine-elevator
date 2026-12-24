import React from 'react';
import { STILL_RAW_URLS, STILL_URLS } from '../utils/rideData';

interface StageProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  layerRefs: React.MutableRefObject<(HTMLDivElement | null)[]>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  traceRef: React.RefObject<HTMLDivElement | null>;
}

export const Stage: React.FC<StageProps> = ({ stageRef, layerRefs, canvasRef, traceRef }) => {
  return (
    <div id="stage" ref={stageRef} data-scene="hero" data-testid="ride-stage">
      {STILL_URLS.map((url, k) => (
        <div
          key={k}
          className="layer"
          data-k={k}
          ref={(el) => {
            layerRefs.current[k] = el;
          }}
        >
          <img
            src={url}
            alt=""
            decoding="async"
            loading={k <= 1 ? 'eager' : 'lazy'}
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.fallback) {
                img.dataset.fallback = '1';
                img.src = STILL_RAW_URLS[k];
              }
            }}
          />
        </div>
      ))}
      <canvas id="flight" ref={canvasRef} data-testid="flight-canvas" />
      <div id="trace" ref={traceRef} aria-hidden="true" />
      <div id="shade" aria-hidden="true" />
    </div>
  );
};
