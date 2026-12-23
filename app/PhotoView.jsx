import { useEffect, useRef, useState } from 'react';
import { fit, maxZoom, reframe } from './viewport';

function gesture(points, rect) {
  const [a, b = a] = points.values();
  return {
    x: ((a.x + b.x) / 2 - rect.left) / rect.width - .5,
    y: ((a.y + b.y) / 2 - rect.top) / rect.height - .5,
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  };
}

export default function PhotoView({ children, compare }) {
  const frame = useRef(null);
  const pointers = useRef(new Map());
  const tap = useRef(null);
  const [view, setView] = useState(fit);
  const zoomed = view.scale > 1;

  useEffect(() => {
    const element = frame.current;
    function wheel(event) {
      if (!event.ctrlKey && !event.metaKey && document.activeElement !== element) return;
      if (!event.cancelable) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const point = {
        x: (event.clientX - rect.left) / rect.width - .5,
        y: (event.clientY - rect.top) / rect.height - .5
      };
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
      setView(current => reframe(current, Math.exp(-delta * .008), point));
    }
    function pinchStart(event) {
      // Keep one-finger page scrolling at fit, but reserve two fingers for the photo.
      if (event.targetTouches.length > 1 && event.cancelable) event.preventDefault();
    }
    element.addEventListener('wheel', wheel, { passive: false });
    element.addEventListener('touchstart', pinchStart, { passive: false });
    return () => {
      element.removeEventListener('wheel', wheel);
      element.removeEventListener('touchstart', pinchStart);
    };
  }, []);

  function start(event) {
    const points = pointers.current;
    if (event.button !== 0 || points.size >= 2) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    points.set(event.pointerId, point);
    tap.current = points.size === 1 ? point : null;
  }

  function move(event) {
    const points = pointers.current;
    if (!points.has(event.pointerId)) return;
    const rect = frame.current.getBoundingClientRect();
    const before = gesture(points, rect);
    points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = gesture(points, rect);
    if (tap.current && Math.hypot(event.clientX - tap.current.x, event.clientY - tap.current.y) > 5) {
      tap.current = null;
    }
    setView(current => reframe(current, after.distance / before.distance, before, after));
  }

  function end(event) {
    const points = pointers.current;
    if (!points.has(event.pointerId)) return;
    if (event.type === 'pointerup' && tap.current) {
      const point = gesture(points, frame.current.getBoundingClientRect());
      setView(current => current.scale === 1 ? reframe(current, 2, point) : reframe(current, 1, point, fit));
    }
    points.delete(event.pointerId);
    tap.current = null;
  }

  function keyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const arrows = {
      ArrowLeft: { x: .15, y: 0 }, ArrowRight: { x: -.15, y: 0 },
      ArrowUp: { x: 0, y: .15 }, ArrowDown: { x: 0, y: -.15 }
    };
    if (event.key === '+' || event.key === '=') setView(current => reframe(current, 2));
    else if (event.key === '-') setView(current => reframe(current, .5));
    else if (event.key === '0' || event.key === 'Escape') setView(fit);
    else if (zoomed && arrows[event.key]) setView(current => reframe(current, 1, fit, arrows[event.key]));
    else return;
    event.preventDefault();
  }

  return (
    <>
      <div className="print">
        <div className="photo-window" ref={frame} tabIndex={0} role="group"
          aria-label="Photo preview. Use plus and minus to zoom, arrow keys to pan, and zero to fit."
          data-zoomed={zoomed} onKeyDown={keyDown}
          onPointerDown={start} onPointerMove={move} onPointerUp={end}
          onPointerCancel={end} onLostPointerCapture={end}>
          <div style={{ transform: `translate(${view.x * 100}%, ${view.y * 100}%) scale(${view.scale})` }}>
            {children}
          </div>
        </div>
        {compare && <span className="tag">Original</span>}
      </div>
      <div className="zoom-tools" role="group" aria-label="Preview zoom">
        <button aria-label="Zoom out" disabled={!zoomed} onClick={() => setView(current => reframe(current, .5))}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>
        </button>
        <output aria-label="Zoom level">{Math.round(view.scale * 100)}%</output>
        <button aria-label="Zoom in" disabled={view.scale >= maxZoom} onClick={() => setView(current => reframe(current, 2))}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>
        </button>
        <button aria-label="Fit photo" disabled={!zoomed} onClick={() => setView(fit)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/></svg>
          Fit
        </button>
      </div>
    </>
  );
}
