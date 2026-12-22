import { useCallback, useEffect, useRef, useState } from 'react';

import {
  MAP_MAX_RADIUS,
  orthogonalNeighbours,
  REGION_SIZE,
  type BuildingCode,
  type MapResponse,
  type RegionCoords,
  type RegionView,
} from '@afterworld/shared';

import { describeError } from '../lib/errors.js';
import type { Dictionary } from '../lib/i18n.js';
import { api } from '../lib/session.js';
import {
  regionKey,
  regionOfTile,
  regionOrigin,
  screenToTile,
  terrainBreakdown,
  terrainColors,
  ZOOM_STEPS,
} from '../lib/world.js';

/** Movement under this many pixels between press and release counts as a tap. */
const TAP_SLOP_PX = 6;
const BACKGROUND = '#05070b';
const FOG = 'rgba(138, 149, 168, 0.22)';
const HOME: { x: number; y: number } = { x: REGION_SIZE / 2, y: REGION_SIZE / 2 };
const CLAIM_MINE = '#5ec8ff';
const CLAIM_OTHER = 'rgba(255, 255, 255, 0.55)';
const STRUCTURE_COLORS: Readonly<Record<BuildingCode, string>> = {
  WAYFINDER_BEACON: '#ffd54a',
  FLUX_GENERATOR: '#ff8a3d',
  DEPOT: '#e7ecf5',
  MATTER_EXTRACTOR: '#c06cff',
};

interface LoadedRegion {
  view: RegionView;
  /** The region pre-rendered at one pixel per tile; scaled up when drawn. */
  bitmap: HTMLCanvasElement;
}

type Selection =
  { kind: 'region'; coords: RegionCoords } | { kind: 'frontier'; coords: RegionCoords } | null;

function renderBitmap(view: RegionView): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = REGION_SIZE;
  canvas.height = REGION_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  terrainColors(view.terrain).forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(i % REGION_SIZE, Math.floor(i / REGION_SIZE), 1, 1);
  });
  return canvas;
}

function maxHazard(hazard: string): number {
  let max = 0;
  for (const digit of hazard) max = Math.max(max, Number(digit));
  return max;
}

type MapClaim = MapResponse['claims'][number];
type MapStructure = MapResponse['structures'][number];

export function WorldMap({
  t,
  home,
}: {
  t: Dictionary;
  home?: { x: number; y: number } | undefined;
}) {
  const homeCamera = home ?? HOME;
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const regionsRef = useRef(new Map<string, LoadedRegion>());
  const frontierRef = useRef(new Map<string, RegionCoords>());
  const claimsRef = useRef(new Map<string, MapClaim>());
  const structuresRef = useRef(new Map<string, MapStructure>());
  const dragRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);

  const [camera, setCamera] = useState(homeCamera);
  // The base loads after the map can open: centre on it once it is known.
  const homeX = home?.x;
  const homeY = home?.y;
  useEffect(() => {
    if (homeX !== undefined && homeY !== undefined) setCamera({ x: homeX, y: homeY });
  }, [homeX, homeY]);
  const [zoom, setZoom] = useState(1);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [revision, setRevision] = useState(0);
  const [selection, setSelection] = useState<Selection>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const tilePx = ZOOM_STEPS[zoom] ?? ZOOM_STEPS[1];
  const centerRegion = regionOfTile(Math.floor(camera.x), Math.floor(camera.y));

  const addRegion = useCallback((view: RegionView) => {
    const key = regionKey(view);
    if (!regionsRef.current.has(key)) {
      regionsRef.current.set(key, { view, bitmap: renderBitmap(view) });
    }
    frontierRef.current.delete(key);
  }, []);

  // Load the window around the region under the camera whenever it changes.
  useEffect(() => {
    let cancelled = false;
    api.getMap(centerRegion.x, centerRegion.y, MAP_MAX_RADIUS).then(
      (map) => {
        if (cancelled) return;
        map.regions.forEach(addRegion);
        for (const coords of map.frontier) {
          const key = regionKey(coords);
          if (!regionsRef.current.has(key)) frontierRef.current.set(key, coords);
        }
        for (const claim of map.claims)
          claimsRef.current.set(`${claim.originX},${claim.originY}`, claim);
        for (const structure of map.structures) {
          structuresRef.current.set(`${structure.x},${structure.y}`, structure);
        }
        setError(null);
        setRevision((r) => r + 1);
      },
      (err: unknown) => {
        if (!cancelled) setError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [centerRegion.x, centerRegion.y, addRegion]);

  // Track the container size so the canvas fills it at device resolution.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setSize({
        width: Math.floor(entry.contentRect.width),
        height: Math.floor(entry.contentRect.height),
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Draw.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, size.width, size.height);

    const regionPx = REGION_SIZE * tilePx;
    const toScreen = (coords: RegionCoords) => {
      const { tileX, tileY } = regionOrigin(coords);
      return {
        sx: Math.round((tileX - camera.x) * tilePx + size.width / 2),
        sy: Math.round((tileY - camera.y) * tilePx + size.height / 2),
      };
    };
    const visible = (sx: number, sy: number) =>
      sx + regionPx > 0 && sy + regionPx > 0 && sx < size.width && sy < size.height;

    for (const { view, bitmap } of regionsRef.current.values()) {
      const { sx, sy } = toScreen(view);
      if (visible(sx, sy)) ctx.drawImage(bitmap, sx, sy, regionPx, regionPx);
    }

    ctx.font = `${Math.max(12, Math.round(regionPx / 6))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const coords of frontierRef.current.values()) {
      const { sx, sy } = toScreen(coords);
      if (!visible(sx, sy)) continue;
      ctx.fillStyle = FOG;
      ctx.fillRect(sx + 1, sy + 1, regionPx - 2, regionPx - 2);
      ctx.fillStyle = 'rgba(231, 236, 245, 0.7)';
      ctx.fillText('?', sx + regionPx / 2, sy + regionPx / 2);
    }

    const tileToScreen = (x: number, y: number) => ({
      px: Math.round((x - camera.x) * tilePx + size.width / 2),
      py: Math.round((y - camera.y) * tilePx + size.height / 2),
    });
    ctx.lineWidth = 2;
    for (const claim of claimsRef.current.values()) {
      const { px, py } = tileToScreen(claim.originX, claim.originY);
      const side = claim.size * tilePx;
      if (px + side < 0 || py + side < 0 || px > size.width || py > size.height) continue;
      ctx.strokeStyle = claim.mine ? CLAIM_MINE : CLAIM_OTHER;
      ctx.strokeRect(px, py, side, side);
    }
    for (const structure of structuresRef.current.values()) {
      const { px, py } = tileToScreen(structure.x, structure.y);
      if (px + tilePx < 0 || py + tilePx < 0 || px > size.width || py > size.height) continue;
      const inset = Math.max(1, Math.floor(tilePx / 5));
      ctx.fillStyle =
        structure.status === 'ACTIVE' ? STRUCTURE_COLORS[structure.code] : 'rgba(255,255,255,0.55)';
      ctx.fillRect(
        px + inset,
        py + inset,
        Math.max(2, tilePx - 2 * inset),
        Math.max(2, tilePx - 2 * inset),
      );
    }

    if (selection) {
      const { sx, sy } = toScreen(selection.coords);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx + 1, sy + 1, regionPx - 2, regionPx - 2);
    }
  }, [camera, tilePx, size, revision, selection]);

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < TAP_SLOP_PX) return;
    drag.moved = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    setCamera((c) => ({ x: c.x - dx / tilePx, y: c.y - dy / tilePx }));
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.id !== event.pointerId || drag.moved) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const { tileX, tileY } = screenToTile(
      event.clientX - rect.left,
      event.clientY - rect.top,
      camera,
      tilePx,
      size,
    );
    const coords = regionOfTile(tileX, tileY);
    const key = regionKey(coords);
    setMessage(null);
    if (regionsRef.current.has(key)) setSelection({ kind: 'region', coords });
    else if (frontierRef.current.has(key)) setSelection({ kind: 'frontier', coords });
    else setSelection(null);
  };

  const discover = async (coords: RegionCoords) => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await api.discover(coords.x, coords.y);
      addRegion(result.region);
      for (const next of orthogonalNeighbours(coords)) {
        const key = regionKey(next);
        if (!regionsRef.current.has(key)) frontierRef.current.set(key, next);
      }
      setRevision((r) => r + 1);
      setSelection({ kind: 'region', coords });
      setMessage(result.discoveredByYou ? t.world.discoveredByYou : t.world.alreadyDiscovered);
    } catch (err) {
      setMessage(describeError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const selected =
    selection?.kind === 'region' ? regionsRef.current.get(regionKey(selection.coords)) : undefined;

  return (
    <main className="world">
      <div ref={containerRef} className="world-canvas">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={t.world.mapLabel}
          style={{ width: size.width, height: size.height }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (dragRef.current = null)}
        />
        <div className="world-controls">
          <button
            type="button"
            className="map-button"
            aria-label={t.world.zoomIn}
            disabled={zoom >= ZOOM_STEPS.length - 1}
            onClick={() => setZoom((z) => Math.min(z + 1, ZOOM_STEPS.length - 1))}
          >
            +
          </button>
          <button
            type="button"
            className="map-button"
            aria-label={t.world.zoomOut}
            disabled={zoom <= 0}
            onClick={() => setZoom((z) => Math.max(z - 1, 0))}
          >
            −
          </button>
          <button
            type="button"
            className="map-button"
            aria-label={t.world.recenter}
            onClick={() => setCamera(homeCamera)}
          >
            ⌂
          </button>
        </div>
        <p className="world-coords" aria-live="polite">
          {centerRegion.x}, {centerRegion.y}
        </p>
      </div>

      {error !== null && (
        <p className="notice world-error" role="alert">
          {describeError(error, t)}
        </p>
      )}

      <section className="world-sheet">
        {selection === null && <p className="muted">{t.world.hint}</p>}

        {selection?.kind === 'frontier' && (
          <>
            <h2>{t.world.unexplored}</h2>
            <p className="muted">
              {t.world.region} {selection.coords.x}, {selection.coords.y}
            </p>
            <p>{t.world.unexploredBody}</p>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => void discover(selection.coords)}
            >
              {busy ? t.world.discovering : t.world.discover}
            </button>
          </>
        )}

        {selected && (
          <>
            <h2>{t.world.archetypes[selected.view.archetype]}</h2>
            <p className="muted">
              {t.world.region} {selected.view.x}, {selected.view.y} · {t.world.hazard}:{' '}
              {t.world.hazardLevels[maxHazard(selected.view.hazard)]}
            </p>
            <ul className="terrain-list">
              {terrainBreakdown(selected.view.terrain)
                .slice(0, 4)
                .map(({ terrain, percent }) => (
                  <li key={terrain}>
                    {t.world.terrains[terrain]} <span className="muted">{percent}%</span>
                  </li>
                ))}
            </ul>
          </>
        )}

        {message !== null && (
          <p className="world-message" role="status">
            {message}
          </p>
        )}

        {selection !== null && (
          <button type="button" className="link-button" onClick={() => setSelection(null)}>
            {t.world.close}
          </button>
        )}
      </section>
    </main>
  );
}
