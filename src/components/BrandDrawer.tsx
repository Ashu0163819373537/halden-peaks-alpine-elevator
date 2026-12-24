import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { DASH_STOPS } from '../utils/rideData';
import type { DrawerKind } from './OverlayUI';

interface BrandDrawerProps {
  active: DrawerKind;
  onClose: () => void;
  onJumpToTime: (t: number) => void;
}

const RESIDENCE_PLANS = [
  { level: 'LEVEL 32', name: 'Three-Bedroom Residence', area: '245 m²', exposure: 'East · South · West', price: 'CHF 6.4M' },
  { level: 'LEVEL 40', name: 'Corner Sky Suite', area: '310 m²', exposure: 'Panoramic Ridge', price: 'CHF 8.9M' },
  { level: 'LEVEL 48', name: 'Sunset Penthouse', area: '460 m²', exposure: 'Full-Floor 360°', price: 'On Request' },
];

export const BrandDrawer: React.FC<BrandDrawerProps> = ({ active, onClose, onJumpToTime }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [date, setDate] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, onClose]);

  useEffect(() => {
    if (active !== 'book') setSubmitted(false);
  }, [active]);

  if (!active) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    setSubmitted(true);
  };

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-end bg-[#101c39]/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={
        active === 'book'
          ? 'Book a Private Viewing'
          : active === 'plans'
          ? 'Floor Plans'
          : active === 'tour'
          ? 'Virtual Tour Chapters'
          : 'Menu'
      }
      onClick={onClose}
    >
      <div
        className="relative flex h-full w-full max-w-[440px] flex-col justify-between border-l border-white/15 bg-[#1d2f57] p-8 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className="mb-8 flex items-center justify-between border-b border-white/15 pb-5">
            <span className="font-[var(--serif)] text-2xl tracking-wide">HALDEN PEAKS</span>
            <button
              type="button"
              aria-label="Close panel"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center border border-white/25 text-white transition hover:border-white hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {active === 'menu' && (
            <div className="flex flex-col gap-5">
              <p className="text-[11px] font-semibold tracking-[0.26em] text-[#b9acd8] uppercase">
                Elevator Stops
              </p>
              <button
                type="button"
                onClick={() => {
                  onJumpToTime(0);
                  onClose();
                }}
                className="border-b border-white/10 pb-3 text-left font-[var(--serif)] text-3xl transition hover:text-[#b9acd8]"
              >
                00 · Upper Valley Dusk
              </button>
              {DASH_STOPS.map((stop, idx) => (
                <button
                  key={stop.label}
                  type="button"
                  onClick={() => {
                    onJumpToTime(stop.targetT);
                    onClose();
                  }}
                  className="border-b border-white/10 pb-3 text-left font-[var(--serif)] text-3xl transition hover:text-[#b9acd8]"
                >
                  0{idx + 1} · {stop.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onJumpToTime(10);
                  onClose();
                }}
                className="border-b border-white/10 pb-3 text-left font-[var(--serif)] text-3xl transition hover:text-[#b9acd8]"
              >
                06 · Night Finale
              </button>
            </div>
          )}

          {active === 'plans' && (
            <div className="flex flex-col gap-5">
              <p className="text-[11px] font-semibold tracking-[0.26em] text-[#b9acd8] uppercase">
                Available Residences
              </p>
              {RESIDENCE_PLANS.map((plan) => (
                <div key={plan.level} className="border border-white/15 bg-white/[0.04] p-5">
                  <div className="mb-1 flex items-center justify-between text-[11px] tracking-[0.22em] text-[#b9acd8]">
                    <span>{plan.level}</span>
                    <span>{plan.area}</span>
                  </div>
                  <div className="font-[var(--serif)] text-2xl">{plan.name}</div>
                  <div className="mt-2 flex items-center justify-between text-xs text-white/75">
                    <span>{plan.exposure}</span>
                    <span className="font-semibold text-white">{plan.price}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {active === 'tour' && (
            <div className="flex flex-col gap-4">
              <p className="text-[11px] font-semibold tracking-[0.26em] text-[#b9acd8] uppercase">
                Select a Chapter
              </p>
              <p className="text-sm leading-relaxed text-white/80">
                Jump directly to any level of the Halden Peaks tower or scroll slowly to ride the full ascent.
              </p>
              <div className="mt-2 grid grid-cols-1 gap-3">
                {[
                  { label: 'Hero Dusk Tower', sub: 'Exterior · 1,840 m', t: 0 },
                  { label: 'Arrival Canopy', sub: 'Private Entry · Level 01', t: 2.38 },
                  { label: 'Double-Height Lobby', sub: 'Concierge & Bar · Level 02', t: 4.02 },
                  { label: 'Three-Bedroom Suite', sub: '245 m² · Level 32', t: 6.12 },
                  { label: 'Sunset Penthouse', sub: 'Golden Hour · Level 48', t: 7.75 },
                  { label: 'Rooftop Infinity Pool', sub: 'Panoramic Deck · Level 50', t: 8.88 },
                  { label: 'Night Finale', sub: 'Summit Beacon', t: 10 },
                ].map((ch) => (
                  <button
                    key={ch.label}
                    type="button"
                    onClick={() => {
                      onJumpToTime(ch.t);
                      onClose();
                    }}
                    className="flex items-center justify-between border border-white/15 bg-white/[0.04] px-4 py-3 text-left transition hover:border-[#b9acd8] hover:bg-white/10"
                  >
                    <span className="font-[var(--serif)] text-lg">{ch.label}</span>
                    <span className="text-[10px] tracking-[0.18em] text-[#b9acd8] uppercase">{ch.sub}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {active === 'book' && (
            <div>
              <p className="text-[11px] font-semibold tracking-[0.26em] text-[#b9acd8] uppercase">
                Private Appointment
              </p>
              <h3 className="mt-2 font-[var(--serif)] text-3xl">Arrange a Viewing</h3>
              {submitted ? (
                <div className="mt-6 border border-[#b9acd8]/50 bg-white/[0.06] p-6">
                  <div className="font-[var(--serif)] text-2xl text-[#b9acd8]">Request Received</div>
                  <p className="mt-2 text-sm leading-relaxed text-white/85">
                    Thank you, {name}. Our private client desk will confirm your visit to Halden Peaks at {email}.
                  </p>
                </div>
              ) : (
                <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit}>
                  <label className="flex flex-col gap-1.5 text-[11px] tracking-[0.2em] text-white/80 uppercase">
                    Full Name
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Elena Lindholm"
                      className="border border-white/25 bg-white/[0.05] px-4 py-3 text-sm tracking-normal text-white normal-case placeholder:text-white/40 focus:border-[#b9acd8] focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-[11px] tracking-[0.2em] text-white/80 uppercase">
                    Email
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@domain.com"
                      className="border border-white/25 bg-white/[0.05] px-4 py-3 text-sm tracking-normal text-white normal-case placeholder:text-white/40 focus:border-[#b9acd8] focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-[11px] tracking-[0.2em] text-white/80 uppercase">
                    Preferred Date
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="border border-white/25 bg-white/[0.05] px-4 py-3 text-sm tracking-normal text-white normal-case focus:border-[#b9acd8] focus:outline-none"
                    />
                  </label>
                  <button
                    type="submit"
                    className="mt-3 h-12 bg-[#b9acd8] text-xs font-semibold tracking-[0.24em] text-[#1f2f5c] uppercase transition hover:bg-[#cabfe5]"
                  >
                    Request Private Visit
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-white/15 pt-4 text-[10px] tracking-[0.24em] text-white/55 uppercase">
          Halden Valley · 1,840 M
        </div>
      </div>
    </div>
  );
};
