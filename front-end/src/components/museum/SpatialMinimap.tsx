import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from '@/interfaces/museumScene';
import classes from './SpatialMinimap.module.css';
import { usePublicT } from '@/core/i18n/public-locale';
import type { ResolvedGallerySlot } from '@/helpers/gallerySlots';

const PAD = 6;
const VB_W = 100;
const VB_H = Math.round((MUSEUM_ROOM_SIZE.depth / MUSEUM_ROOM_SIZE.width) * VB_W);

/** Chuyển toạ độ mét (x, z) của hiện vật sang hệ SVG của sơ đồ mặt bằng. */
function toPlan(x: number, z: number) {
  const nx = (x + MUSEUM_ROOM_SIZE.width / 2) / MUSEUM_ROOM_SIZE.width;
  const nz = (z + MUSEUM_ROOM_SIZE.depth / 2) / MUSEUM_ROOM_SIZE.depth;
  return {
    cx: PAD + Math.min(1, Math.max(0, nx)) * (VB_W - PAD * 2),
    cy: PAD + Math.min(1, Math.max(0, nz)) * (VB_H - PAD * 2),
  };
}

/** Registered after MuseumControls. Update only the indicator on demand, including Home and guided views. */
export function VisitorMarker({ marker }: { marker: RefObject<SVGGElement> }) {
  const last = useRef({ x: NaN, z: NaN, yaw: NaN });
  useFrame(({ camera }) => {
    if (!marker.current) return;
    const { x, y, z, w } = camera.quaternion;
    const yaw = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
    const pose = last.current;
    if (pose.x === camera.position.x && pose.z === camera.position.z && pose.yaw === yaw && marker.current.hasAttribute('transform')) return;
    pose.x = camera.position.x; pose.z = camera.position.z; pose.yaw = yaw;
    const { cx, cy } = toPlan(pose.x, pose.z);
    const transform = `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${(-yaw * 180 / Math.PI).toFixed(1)})`;
    if (marker.current.getAttribute('transform') !== transform) marker.current.setAttribute('transform', transform);
  });
  return null;
}

/**
 * Mini-map 2D (radar) ở góc màn hình: sơ đồ mặt bằng phòng + chấm sáng từng hiện vật,
 * chấm được chọn phát hào quang. Click vào chấm để chọn hiện vật đó.
 */
export function SpatialMinimap({ marker, slots, displays, selectedId, onSelect, searchMatchIds, searchTargetId }: {
  marker: RefObject<SVGGElement>;
  slots: readonly ResolvedGallerySlot[];
  displays: readonly MuseumDisplay[]; selectedId: string | null; onSelect: (id: string) => void;
  searchMatchIds?: ReadonlySet<string>; searchTargetId?: string;
}) {
  const t = usePublicT();
  const inRoom = displays.filter((d) => !d.isOutsideRoom);
  // Bục trống chỉ là mốc không gian: không có tên, không bấm được, không tính vào số hiện vật.
  const emptySlots = slots.filter((item) => !item.exhibit).map((item) => item.slot);
  if (inRoom.length === 0 && emptySlots.length === 0) return null;

  return (
    <div className={classes.map} role="group" aria-label={t('ui.minimap.aria', 'Sơ đồ mặt bằng phòng trưng bày')}>
      <p className={classes.caption}>{t('ui.minimap.caption', 'Sơ đồ phòng')}</p>
      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className={classes.svg} aria-label={t('ui.minimap.svg-aria', 'Sơ đồ {count} hiện vật trong phòng', { count: inRoom.length })}>
        <rect x={PAD} y={PAD} width={VB_W - 2 * PAD} height={VB_H - 2 * PAD} rx="2" className={classes.room} />
        {emptySlots.map((slot) => {
          const { cx, cy } = toPlan(slot.position[0], slot.position[2]);
          return <circle key={slot.id} cx={cx} cy={cy} r={slot.plinthKind === 'hero' ? 3.4 : 2.4} className={classes.emptySlot} aria-hidden="true" />;
        })}
        {inRoom.map((d) => {
          const { cx, cy } = toPlan(d.position[0], d.position[2]);
          const active = d.id === selectedId;
          return (
            <g key={d.id} className={active ? classes.dotActive : classes.dot} onClick={() => onSelect(d.id)}
              data-mount={d.presentation?.mode} data-search-match={searchMatchIds?.has(d.id) || undefined} data-search-target={searchTargetId === d.id || undefined}
              role="button" tabIndex={0} aria-label={t('ui.minimap.go-to', 'Đi tới {name}', { name: d.title })} aria-pressed={active}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(d.id); } }}>
              <circle cx={cx} cy={cy} r="5" className={classes.hitArea} />
              {searchMatchIds?.has(d.id) && <circle cx={cx} cy={cy} r="5.5" className={classes.searchMatch} />}
              {searchTargetId === d.id && <circle cx={cx} cy={cy} r="9" className={classes.searchTarget} />}
              {active && <circle cx={cx} cy={cy} r="7" className={classes.halo} />}
              <circle cx={cx} cy={cy} r={active ? 3.4 : 2.4} />
              {d.presentation?.mode === 'suspended' && <path d="M-3 -5L0 -8L3 -5" transform={`translate(${cx} ${cy})`}
                fill="none" stroke="#b4ecff" strokeWidth="1.5" strokeLinecap="round" />}
              <title>{d.title}</title>
            </g>
          );
        })}
        <g ref={marker} data-visitor-marker aria-hidden="true" pointerEvents="none">
          <path d="M0 0L-11 -17Q0 -22 11 -17Z" fill="#57e1c3" opacity=".36" />
          <path d="M0 -5L3.6 3L0 1.6L-3.6 3Z" fill="#9effe9" stroke="#112e29" strokeWidth=".8" />
        </g>
      </svg>
    </div>
  );
}
