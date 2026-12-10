import { regions } from '@/lib/boutique-order';
import type { CustomerUser } from '@/lib/customer-client';
import styles from './account.module.css';

export function OrderContactFields({ user, prefix }: { user?: CustomerUser; prefix: string }) {
  return (
    <>
      <div className={styles.field}>
        <label htmlFor={prefix + '-phone'}>Téléphone WhatsApp</label>
        <input
          className={styles.input}
          id={prefix + '-phone'}
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="77 000 00 00"
          required
          minLength={8}
          maxLength={35}
          defaultValue={user?.phone ?? ''}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor={prefix + '-region'}>Région</label>
        <select
          className={styles.input}
          id={prefix + '-region'}
          name="region"
          autoComplete="address-level1"
          required
          defaultValue={user?.region ?? ''}
        >
          <option value="">Choisir votre région</option>
          {regions.map((region) => (
            <option key={region}>{region}</option>
          ))}
        </select>
      </div>
      <div className={styles.field}>
        <label htmlFor={prefix + '-locality'}>Localité ou quartier</label>
        <input
          className={styles.input}
          id={prefix + '-locality'}
          name="locality"
          autoComplete="address-level2"
          maxLength={120}
          minLength={2}
          required
          defaultValue={user?.locality ?? ''}
        />
      </div>
    </>
  );
}
