import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import styles from '@/components/infra/infra.module.css';
import { InfraVisualImages } from '@/components/infra/infra-visual-images';

export default function InfraAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <section className={styles.auth}>
      <div className={styles.visual}>
        <Link href="/infra" className={styles.visualBrand}>
          Gaindé <strong>Infra</strong>
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
        <InfraVisualImages />
        <p className={styles.visualCaption}>
          Pour les terrains
          <br />
          et les salles de sport.
        </p>
      </div>
      <div className={styles.panel}>{children}</div>
    </section>
  );
}
