import { orderSteps, type OrderDetails, type OrderStatus } from '@/lib/boutique-order';
import styles from './order-progress.module.css';

export function OrderProgress({
  status,
  fulfillment,
}: {
  status: OrderStatus;
  fulfillment: OrderDetails['fulfillment'];
}) {
  if (status === 'cancelled') return <p className={styles.cancelled}>Commande annulée</p>;
  const steps = orderSteps(fulfillment);
  const current = steps.findIndex((step) => step.id === status);
  return (
    <div className={styles.progress}>
      <progress value={current + 1} max={steps.length} aria-label="Progression de la commande" />
      <ol>
        {steps.map((step, index) => (
          <li
            key={step.id}
            data-reached={index <= current}
            aria-current={index === current ? 'step' : undefined}
          >
            <span aria-hidden="true" />
            {step.label}
          </li>
        ))}
      </ol>
    </div>
  );
}
