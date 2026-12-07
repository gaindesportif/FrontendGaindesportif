'use client';

import Image from 'next/image';
import { useState, type CSSProperties } from 'react';
import styles from './infra.module.css';

const photos = [
  { src: '/images/infra/terrain-dakar.webp', width: 1120, height: 1400, priority: true },
  { src: '/images/infra/salle-equipements.webp', width: 1000, height: 1250, priority: false },
];

export function InfraVisualImages() {
  const [loaded, setLoaded] = useState<string[]>([]);
  const ready = loaded.length === photos.length;

  return (
    <div className={styles.visualImages} aria-hidden="true" data-ready={ready}>
      {photos.map(({ src, width, height, priority }) => (
        <div key={src} className={styles.visualFrame}>
          <div
            className={styles.visualPhoto}
            style={{ '--photo-source': `url("${src}")` } as CSSProperties}
          >
            <Image
              src={src}
              alt=""
              width={width}
              height={height}
              preload={priority}
              loading={priority ? undefined : 'eager'}
              unoptimized
              onLoad={() =>
                setLoaded((current) => (current.includes(src) ? current : [...current, src]))
              }
            />
          </div>
        </div>
      ))}
    </div>
  );
}
