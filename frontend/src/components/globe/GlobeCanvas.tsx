import { useEffect, useMemo, useRef, useState } from 'react';
import { Raycaster, Vector2, Vector3 } from 'three';
import type { LocationStat } from '@atlas/shared';
import { CATEGORY_META } from '@atlas/shared';
import type { Theme } from '../../hooks/useTheme';
import { ARC_SEGMENTS, createGlobeScene } from './globeScene';
import type { GlobePalette, GlobeScene, Marker } from './globeScene';

const PALETTES: Record<Theme, GlobePalette> = {
  light: { dot: '#9a917f', occluder: '#ece7dc', glow: '#e8492a', arc: '#e8492a', dark: false },
  dark: { dot: '#77757f', occluder: '#0f0f12', glow: '#ff6b4a', arc: '#ff8a6e', dark: true },
};

const AUTO_ROTATE_SPEED = 0.0018;
const DRAG_SENSITIVITY = 0.005;
const INERTIA = 0.94;
const MAX_TILT = 1.1;
const ARC_CYCLE_SECONDS = 4.5;

interface Hover {
  readonly location: LocationStat;
  readonly x: number;
  readonly y: number;
}

interface Props {
  readonly locations: readonly LocationStat[];
  readonly theme: Theme;
  readonly onSelect?: (location: LocationStat) => void;
}

/** Finds the front-facing marker under the pointer, if any. */
function pickMarker(
  globe: GlobeScene,
  raycaster: Raycaster,
  pointer: Vector2,
): Marker | undefined {
  raycaster.setFromCamera(pointer, globe.camera);
  const hits = raycaster.intersectObjects(globe.markers.map((m) => m.hit), false);
  const world = new Vector3();
  const front = hits.find((h) => h.object.getWorldPosition(world).z > 0.15);
  return front ? globe.markers.find((m) => m.hit === front.object) : undefined;
}

function animateFrame(globe: GlobeScene, time: number): void {
  globe.markers.forEach((marker) => {
    const t = ((time / 1000 + marker.phase) % 2.4) / 2.4;
    marker.ring.scale.setScalar(1 + t * 2.6);
    marker.ring.material.opacity = 0.8 * (1 - t);
  });
  globe.arcs.forEach((arc) => {
    const t = ((time / 1000 / ARC_CYCLE_SECONDS + arc.offset) % 1.4) / 1.4;
    const head = Math.min(1, t * 1.6);
    const tail = Math.max(0, t * 1.6 - 0.6);
    const start = Math.floor(tail * ARC_SEGMENTS);
    arc.line.geometry.setDrawRange(start, Math.max(0, Math.floor(head * ARC_SEGMENTS) - start + 1));
  });
}

export default function GlobeCanvas({ locations, theme, onSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<GlobeScene | null>(null);
  const onSelectRef = useRef(onSelect);
  const [hover, setHover] = useState<Hover | null>(null);

  onSelectRef.current = onSelect;

  // Rebuild the scene only when the plotted content changes, not on every new array identity.
  const contentKey = locations.map((l) => `${l.city}:${l.count}:${l.dominantCategory}`).join('|');
  const stableLocations = useMemo(() => locations, [contentKey]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    let globe: GlobeScene;
    try {
      globe = createGlobeScene(canvas, stableLocations, PALETTES[theme]);
    } catch (error) {
      console.error('WebGL unavailable, globe disabled', error);
      return undefined;
    }
    sceneRef.current = globe;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const raycaster = new Raycaster();
    const pointer = new Vector2();
    const drag = { active: false, moved: false, x: 0, y: 0, vx: 0, vy: 0 };
    let visible = true;
    let frame = 0;

    const resize = () => {
      const { width, height } = container.getBoundingClientRect();
      globe.renderer.setSize(width, height, false);
      globe.camera.aspect = width / Math.max(1, height);
      globe.camera.updateProjectionMatrix();
    };

    const loop = (time: number) => {
      frame = requestAnimationFrame(loop);
      if (!visible) return;
      if (!drag.active) {
        globe.globe.rotation.y += drag.vy + (reducedMotion ? 0 : AUTO_ROTATE_SPEED);
        globe.globe.rotation.x = Math.max(-MAX_TILT, Math.min(MAX_TILT, globe.globe.rotation.x + drag.vx));
        drag.vx *= INERTIA;
        drag.vy *= INERTIA;
      }
      if (!reducedMotion) animateFrame(globe, time);
      globe.renderer.render(globe.scene, globe.camera);
    };

    const updatePointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      return rect;
    };

    const onPointerDown = (event: PointerEvent) => {
      Object.assign(drag, { active: true, moved: false, x: event.clientX, y: event.clientY, vx: 0, vy: 0 });
      canvas.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent) => {
      const rect = updatePointer(event);
      if (drag.active) {
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        drag.vy = dx * DRAG_SENSITIVITY;
        drag.vx = dy * DRAG_SENSITIVITY;
        globe.globe.rotation.y += drag.vy;
        globe.globe.rotation.x = Math.max(-MAX_TILT, Math.min(MAX_TILT, globe.globe.rotation.x + drag.vx));
        Object.assign(drag, { x: event.clientX, y: event.clientY });
        setHover(null);
        return;
      }
      const marker = pickMarker(globe, raycaster, pointer);
      canvas.style.cursor = marker ? 'pointer' : 'grab';
      setHover(marker ? { location: marker.location, x: event.clientX - rect.left, y: event.clientY - rect.top } : null);
    };

    const onPointerUp = (event: PointerEvent) => {
      const wasClick = drag.active && !drag.moved;
      drag.active = false;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      if (!wasClick) return;
      updatePointer(event);
      const marker = pickMarker(globe, raycaster, pointer);
      if (marker) onSelectRef.current?.(marker.location);
    };

    const onLeave = () => setHover(null);
    const onCancel = () => {
      drag.active = false;
      setHover(null);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting) && document.visibilityState === 'visible';
    });
    intersection.observe(container);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointercancel', onCancel);
    resize();
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersection.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('pointercancel', onCancel);
      globe.dispose();
      sceneRef.current = null;
    };
    // The scene is rebuilt only when the data changes; theme updates are applied below.
  }, [stableLocations]);

  useEffect(() => {
    sceneRef.current?.applyPalette(PALETTES[theme]);
  }, [theme]);

  return (
    <div ref={containerRef} className="relative h-full w-full">
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
        aria-label="Interactive globe of the cities behind each milestone. Drag to rotate; select a city to filter the archive."
        role="img"
      />
      {hover && (
        <div
          className="pointer-events-none absolute z-10 min-w-44 -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-2xl border border-line bg-bg-elevated/95 px-4 py-3 shadow-card backdrop-blur"
          style={{ left: hover.x, top: hover.y }}
        >
          <p className="eyebrow" style={{ color: CATEGORY_META[hover.location.dominantCategory].color }}>
            {hover.location.country}
          </p>
          <p className="display mt-1 text-xl">{hover.location.city}</p>
          <p className="mt-1 text-xs text-fg-muted">
            {hover.location.count} milestone{hover.location.count === 1 ? '' : 's'} · {hover.location.orgs.slice(0, 3).join(', ')}
            {hover.location.orgs.length > 3 ? '…' : ''}
          </p>
          <p className="mt-2 text-[11px] text-fg-subtle">Click to filter the archive</p>
        </div>
      )}
    </div>
  );
}
