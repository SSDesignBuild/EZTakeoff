import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import './RoomSettingsCarousel.css';

type Stop = { left: number; title: string };

/** The native scroll surface handles swipe, trackpads and focus entering a field. */
export function RoomSettingsCarousel({ label, children }: { label: string; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const id = useId();
  const [stops, setStops] = useState<Stop[]>([]);
  const [active, setActive] = useState(0);
  const useClientLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
  useClientLayout(() => {
    const rail = track.current;
    if (!rail) return;
    let cards: HTMLElement[] = [];
    let positions: Stop[] = [];
    let frame = 0;

    function measure() {
      if (!rail || !rail.clientWidth) return;
      const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
      const available: Stop[] = [];
      let height = 0;
      for (const card of cards) {
        const left = Math.min(max, card.offsetLeft);
        if (!available.length || left > available[available.length - 1].left + 1) {
          available.push({ left, title: card.dataset.cardTitle || '' });
        }
        if (card.offsetLeft + card.offsetWidth > rail.scrollLeft + 2 && card.offsetLeft < rail.scrollLeft + rail.clientWidth - 2) {
          const content = card.firstElementChild as HTMLElement | null;
          height = Math.max(height, (content?.scrollHeight ?? 0) + card.offsetHeight - card.clientHeight);
        }
      }
      if (height) rail.style.setProperty('--room-content-height', height + 'px');
      const actions=rail.closest('.room-config')?.querySelector<HTMLElement>('.room-reference-actions');
      const footer=actions&&getComputedStyle(actions).position==='fixed'?actions.getBoundingClientRect().height:0;
      rail.style.setProperty('--room-available-height',Math.max(216,window.innerHeight-Math.max(0,rail.getBoundingClientRect().top)-footer-48)+'px');
      positions = available;
      setStops(previous => previous.length === available.length && previous.every((s,i) => s.left === available[i].left && s.title === available[i].title) ? previous : available);
      let nearest = 0;
      positions.forEach((stop, i) => {
        if (Math.abs(stop.left - rail.scrollLeft) < Math.abs(positions[nearest].left - rail.scrollLeft)) nearest = i;
      });
      setActive(nearest);
    }

    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }
    const resize = new ResizeObserver(schedule);
    function observeCards() {
      if (!rail) return;
      resize.disconnect();
      resize.observe(rail);
      cards = Array.from(rail.children).filter((node): node is HTMLElement => node instanceof HTMLElement);
      for (const card of cards) {
        if (card.firstElementChild) resize.observe(card.firstElementChild);
        const fields=card.querySelector('.room-settings-fields');if(fields)resize.observe(fields);
      }
      measure();
    }
    const mutation = new MutationObserver(observeCards);
    mutation.observe(rail, { childList: true });
    observeCards();
    rail.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize',schedule);
    return () => {
      rail.removeEventListener('scroll', schedule);
      window.removeEventListener('resize',schedule);
      mutation.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  function go(index: number) {
    const stop = stops[index];
    if (stop) track.current?.scrollTo({ left: stop.left, behavior: 'instant' });
  }
  const navigable = stops.length > 1;
  return <div className="room-carousel" role="region" aria-roledescription="carousel" aria-label={label}>
    <div className="room-carousel-stage">
      {navigable && <button type="button" className="room-card-arrow room-card-arrow--prev" aria-label="Previous settings card" aria-controls={id}
        onClick={() => go(active === 0 ? stops.length - 1 : active - 1)}><span aria-hidden="true">‹</span></button>}
      <div className="room-carousel-track" ref={track} id={id} tabIndex={0} aria-label={label}
        onKeyDown={event => {
          if (event.target !== event.currentTarget) return;
          const keys: Record<string,number> = { ArrowLeft: active - 1, ArrowRight: active + 1, Home: 0, End: stops.length - 1 };
          if (event.key in keys) { event.preventDefault(); go(Math.max(0, Math.min(stops.length - 1, keys[event.key]))); }
        }}>{children}</div>
      {navigable && <button type="button" className="room-card-arrow room-card-arrow--next" aria-label="Next settings card" aria-controls={id}
        onClick={() => go(active === stops.length - 1 ? 0 : active + 1)}><span aria-hidden="true">›</span></button>}
    </div>
    {navigable && <div className="room-card-dots" role="group" aria-label="Choose settings card">
      {stops.map((stop,i) => <button type="button" key={stop.title + i} aria-label={'Show ' + stop.title} aria-controls={id}
        aria-current={i === active ? 'true' : undefined} onClick={() => go(i)} />)}
    </div>}
  </div>;
}
