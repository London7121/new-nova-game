import { useEffect, useState } from 'react';

import {
  terrainFromCode,
  type BuildingCatalogResponse,
  type BuildingDefinitionView,
  type BuildingView,
  type HomeResponse,
} from '@afterworld/shared';

import {
  balancesOf,
  BUILDING_GLYPHS,
  canAfford,
  DEPOSIT_GLYPH,
  formatAmounts,
  formatCountdown,
  formatSeconds,
  progress,
} from '../lib/base.js';
import { describeError } from '../lib/errors.js';
import type { Dictionary } from '../lib/i18n.js';
import { useNow } from '../lib/useHome.js';
import { api } from '../lib/session.js';
import { TERRAIN_COLORS } from '../lib/world.js';

type Selection =
  { kind: 'deposit' } | { kind: 'tile'; tileId: string } | { kind: 'building'; id: string } | null;

interface Props {
  t: Dictionary;
  home: HomeResponse;
  onChange: () => Promise<void>;
}

export function BaseScreen({ t, home, onChange }: Props) {
  const [catalog, setCatalog] = useState<BuildingCatalogResponse | null>(null);
  const [selection, setSelection] = useState<Selection>(
    home.onboardingStep === 'GATHER_MATTER' ? { kind: 'deposit' } : null,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const pending = home.gatherJob !== null || home.buildings.some((b) => b.completesAt !== null);
  const now = useNow(pending);
  const balances = balancesOf(home);

  useEffect(() => {
    api.getCatalog().then(setCatalog, (err: unknown) => setMessage(describeError(err, t)));
  }, [t]);

  const act = async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await onChange();
      if (success) setMessage(success);
    } catch (err) {
      setMessage(describeError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const buildingAt = new Map(home.buildings.map((b) => [b.tileId, b]));
  const selectTile = (tileId: string) => {
    setMessage(null);
    if (tileId === home.deposit.tileId) return setSelection({ kind: 'deposit' });
    const building = buildingAt.get(tileId);
    setSelection(building ? { kind: 'building', id: building.id } : { kind: 'tile', tileId });
  };
  const isSelected = (tileId: string) =>
    (selection?.kind === 'deposit' && tileId === home.deposit.tileId) ||
    (selection?.kind === 'tile' && selection.tileId === tileId) ||
    (selection?.kind === 'building' && buildingAt.get(tileId)?.id === selection.id);

  return (
    <main className="screen base">
      <h1>{t.base.title}</h1>

      {home.onboardingStep !== 'DONE' && (
        <section className="guide" aria-label={t.base.guideTitle}>
          <h2>{t.base.guideTitle}</h2>
          <p
            className={
              home.onboardingStep === 'GATHER_MATTER'
                ? 'guide-step guide-step--now'
                : 'guide-step guide-step--done'
            }
          >
            {t.base.guideGather}
          </p>
          <p
            className={
              home.onboardingStep === 'BUILD_BEACON' ? 'guide-step guide-step--now' : 'guide-step'
            }
          >
            {t.base.guideBuild}
          </p>
        </section>
      )}

      <div
        className="claim-grid"
        style={{ gridTemplateColumns: `repeat(${home.claim.size}, 1fr)` }}
        role="grid"
      >
        {home.claim.tiles.map((tile) => {
          const terrain = terrainFromCode(tile.terrain);
          const building = buildingAt.get(tile.id);
          const isDeposit = tile.id === home.deposit.tileId;
          return (
            <button
              key={tile.id}
              type="button"
              role="gridcell"
              className={`claim-tile${isSelected(tile.id) ? ' claim-tile--selected' : ''}${
                building?.status === 'UNDER_CONSTRUCTION' ? ' claim-tile--building' : ''
              }`}
              style={{ background: terrain ? TERRAIN_COLORS[terrain] : undefined }}
              aria-label={
                isDeposit
                  ? t.base.deposit
                  : building
                    ? t.buildings[building.code].name
                    : terrain
                      ? t.world.terrains[terrain]
                      : t.base.emptyTile
              }
              onClick={() => selectTile(tile.id)}
            >
              {isDeposit ? DEPOSIT_GLYPH : building ? BUILDING_GLYPHS[building.code] : ''}
            </button>
          );
        })}
      </div>

      <section className="base-panel">
        {selection === null && <p className="muted">{t.base.pickTile}</p>}

        {selection?.kind === 'deposit' && (
          <>
            <h2>
              {DEPOSIT_GLYPH} {t.base.deposit}
            </h2>
            <p className="muted">
              {t.base.reserve}: {home.deposit.reserve} / {home.deposit.reserveMax}
            </p>
            {home.gatherJob ? (
              <Progress
                label={`${t.base.gathering} +${home.gatherJob.amount} M`}
                value={progress(home.gatherJob.startedAt, home.gatherJob.dueAt, now)}
                remaining={formatCountdown(Date.parse(home.gatherJob.dueAt) - now)}
              />
            ) : (
              <button
                type="button"
                className="button"
                disabled={busy || home.deposit.reserve <= 0}
                onClick={() => void act(() => api.startGather(home.deposit.id))}
              >
                {t.base.gather}
              </button>
            )}
          </>
        )}

        {selection?.kind === 'tile' && (
          <BuildMenu
            t={t}
            catalog={catalog}
            home={home}
            balances={balances}
            busy={busy}
            blocked={(() => {
              const tile = home.claim.tiles.find((x) => x.id === selection.tileId);
              return tile?.terrain === 'W' || tile?.terrain === 'M';
            })()}
            onBuild={(code) =>
              void act(async () => {
                const created = await api.build(code, selection.tileId);
                setSelection({ kind: 'building', id: created.id });
              }, t.base.built)
            }
          />
        )}

        {selection?.kind === 'building' &&
          (() => {
            const building = home.buildings.find((b) => b.id === selection.id);
            if (!building) return <p className="muted">{t.base.pickTile}</p>;
            return (
              <BuildingPanel
                t={t}
                building={building}
                definition={catalog?.buildings.find((d) => d.code === building.code)}
                now={now}
                busy={busy}
                onCancel={() =>
                  void act(async () => {
                    await api.cancelBuilding(building.id);
                    setSelection(null);
                  })
                }
              />
            );
          })()}

        {message !== null && (
          <p className="base-message" role="status">
            {message}
          </p>
        )}
      </section>
    </main>
  );
}

function Progress({
  label,
  value,
  remaining,
}: {
  label: string;
  value: number;
  remaining: string;
}) {
  return (
    <div className="progress">
      <div className="progress-label">
        <span>{label}</span>
        <span>{remaining}</span>
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={Math.round(value * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="progress-fill" style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
    </div>
  );
}

function effectLine(t: Dictionary, d: BuildingDefinitionView): string {
  const parts: string[] = [];
  if (Object.keys(d.producesPerHour).length > 0) {
    parts.push(`${t.base.produces} ${formatAmounts(d.producesPerHour)}/${t.base.perHour}`);
  }
  if (Object.keys(d.consumesPerHour).length > 0) {
    parts.push(`${t.base.consumes} ${formatAmounts(d.consumesPerHour)}/${t.base.perHour}`);
  }
  if (d.storageBonus > 0) parts.push(`${t.base.storage} +${d.storageBonus}`);
  return parts.join(' · ');
}

function BuildMenu({
  t,
  catalog,
  home,
  balances,
  busy,
  blocked,
  onBuild,
}: {
  t: Dictionary;
  catalog: BuildingCatalogResponse | null;
  home: HomeResponse;
  balances: ReturnType<typeof balancesOf>;
  busy: boolean;
  blocked: boolean;
  onBuild: (code: BuildingDefinitionView['code']) => void;
}) {
  if (blocked) return <p className="muted">{t.base.terrainBlocked}</p>;
  if (!catalog) return <p className="muted">{t.loading}</p>;
  const active = new Set(home.buildings.filter((b) => b.status === 'ACTIVE').map((b) => b.code));
  const counts = new Map<string, number>();
  for (const b of home.buildings) counts.set(b.code, (counts.get(b.code) ?? 0) + 1);

  return (
    <ul className="build-list">
      {catalog.buildings.map((d) => {
        const missingDeps = d.requires.filter((code) => !active.has(code));
        const atLimit = d.maxPerPlayer !== null && (counts.get(d.code) ?? 0) >= d.maxPerPlayer;
        const affordable = canAfford(d.cost, balances);
        const effect = effectLine(t, d);
        return (
          <li key={d.code} className="build-item">
            <div className="build-head">
              <strong>
                {BUILDING_GLYPHS[d.code]} {t.buildings[d.code].name}
              </strong>
              <button
                type="button"
                className="button button--small"
                disabled={busy || atLimit || missingDeps.length > 0 || !affordable}
                onClick={() => onBuild(d.code)}
              >
                {t.base.build}
              </button>
            </div>
            <p className="muted">{t.buildings[d.code].description}</p>
            <p className={affordable ? 'build-meta' : 'build-meta build-meta--short'}>
              {formatAmounts(d.cost)} · {t.base.buildTime}{' '}
              {formatSeconds(d.constructionSeconds, { s: 's', min: 'min' })}
              {effect && ` · ${effect}`}
            </p>
            {missingDeps.length > 0 && (
              <p className="build-meta build-meta--short">
                {t.base.requires}: {missingDeps.map((code) => t.buildings[code].name).join(', ')}
              </p>
            )}
            {atLimit && <p className="build-meta build-meta--short">{t.errors.buildingLimit}</p>}
          </li>
        );
      })}
    </ul>
  );
}

function BuildingPanel({
  t,
  building,
  definition,
  now,
  busy,
  onCancel,
}: {
  t: Dictionary;
  building: BuildingView;
  definition: BuildingDefinitionView | undefined;
  now: number;
  busy: boolean;
  onCancel: () => void;
}) {
  const constructing = building.status === 'UNDER_CONSTRUCTION' && building.completesAt;
  return (
    <>
      <h2>
        {BUILDING_GLYPHS[building.code]} {t.buildings[building.code].name}
      </h2>
      <p className="muted">{t.buildings[building.code].description}</p>
      {constructing && building.constructionStartedAt ? (
        <>
          <Progress
            label={t.base.underConstruction}
            value={progress(building.constructionStartedAt, building.completesAt ?? '', now)}
            remaining={formatCountdown(Date.parse(building.completesAt ?? '') - now)}
          />
          <button type="button" className="link-button" disabled={busy} onClick={onCancel}>
            {t.base.cancel}
          </button>
          <span className="muted"> {t.base.cancelHint}</span>
        </>
      ) : (
        <p>
          {t.base.active}
          {definition && effectLine(t, definition) && ` · ${effectLine(t, definition)}`}
          {Object.keys(definition?.consumesPerHour ?? {}).length > 0 &&
            ` · ${t.base.efficiency} ${Math.round(building.efficiencyBasisPoints / 100)}%`}
        </p>
      )}
    </>
  );
}
