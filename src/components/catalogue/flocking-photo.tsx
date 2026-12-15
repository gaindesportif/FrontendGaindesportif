'use client';

import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { flockingInks, type OrderFlocking, type Placement } from '@/lib/boutique-order';
import styles from './catalogue.module.css';

type Layer = 'namePosition' | 'numberPosition';
const limits = { x: [25, 75], y: [20, 80] } as const;

function limit(value: number, axis: keyof Placement) {
  return Math.min(limits[axis][1], Math.max(limits[axis][0], Math.round(value)));
}

export function FlockingPhoto({
  url,
  value,
  onMove,
  light = false,
  loading,
}: {
  url: string;
  value: OrderFlocking;
  onMove?: (layer: Layer, position: Placement) => void;
  light?: boolean;
  loading?: 'eager' | 'lazy';
}) {
  const drag = useRef<{ layer: Layer; id: number; x: number; y: number } | null>(null);
  const [aspectRatio, setAspectRatio] = useState(0);
  const [failed, setFailed] = useState(false);
  function startMove(event: PointerEvent<HTMLDivElement>) {
    if (!onMove || event.button !== 0 || !(event.target instanceof HTMLElement)) return;
    const layer = event.target.closest<HTMLButtonElement>('button[data-layer]')?.dataset.layer;
    if (layer !== 'namePosition' && layer !== 'numberPosition') return;
    const position = value[layer];
    const rect = event.currentTarget.getBoundingClientRect();
    drag.current = {
      layer,
      id: event.pointerId,
      x: position.x - ((event.clientX - rect.left) / rect.width) * 100,
      y: position.y - ((event.clientY - rect.top) / rect.height) * 100,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!active || active.id !== event.pointerId) return;
    onMove?.(active.layer, {
      x: limit(((event.clientX - rect.left) / rect.width) * 100 + active.x, 'x'),
      y: limit(((event.clientY - rect.top) / rect.height) * 100 + active.y, 'y'),
    });
  }
  const ink = value.inkColor ? flockingInks[value.inkColor] : undefined;
  const photoStyle = {
    '--photo-ratio': aspectRatio || 1,
    '--flocking-ink': ink?.fill,
    '--flocking-outline': ink?.outline,
  } as CSSProperties;
  if (failed) return <p role="status">La photo du verso est momentanément indisponible.</p>;
  return (
    <div
      className={styles.printPhoto}
      data-light={light}
      data-ink-color={value.inkColor}
      style={photoStyle}
      onPointerDown={startMove}
      onPointerMove={move}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
    >
      {/* Les positions utilisent les proportions de la photo originale. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt="Verso du maillot"
        draggable={false}
        loading={loading}
        referrerPolicy="no-referrer"
        onLoad={
          onMove
            ? ({ currentTarget }) =>
                setAspectRatio(currentTarget.naturalWidth / currentTarget.naturalHeight)
            : undefined
        }
        onError={() => setFailed(true)}
      />
      {/* Le cadre prend sa hauteur de l’image, même si elle se charge avant JavaScript. */}
      {(['namePosition', 'numberPosition'] as const).map((layer) => {
        const name = layer === 'namePosition';
        const position = value[layer];
        const text = name ? value.name : value.number;
        const style = { left: position.x + '%', top: position.y + '%' };
        if (!text) return null;
        if (!onMove)
          return (
            <span key={layer} className={styles.printLayer} data-name={name} style={style}>
              {text}
            </span>
          );
        return (
          <button
            key={layer}
            type="button"
            className={styles.printLayer}
            data-name={name}
            style={style}
            aria-label={name ? 'Position du nom' : 'Position du numéro'}
            aria-describedby="print-instructions"
            data-layer={layer}
            onKeyDown={(event) => {
              const directions: Record<string, [number, number]> = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              };
              const direction = directions[event.key];
              if (!direction) return;
              event.preventDefault();
              const step = event.shiftKey ? 5 : 1;
              onMove(layer, {
                x: limit(position.x + direction[0] * step, 'x'),
                y: limit(position.y + direction[1] * step, 'y'),
              });
            }}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
