import { z } from 'zod';
import { orderFlockingSchema } from '@/lib/boutique-order';
import type { PublicProduct } from '@/lib/catalogue';

const schema = z.object({
  size: z.string().max(60),
  color: z.string().max(60),
  quantity: z.string().max(3),
  kid: z.boolean(),
  age: z.string().max(2),
  edition: z.enum(['fan', 'player']),
  fulfillment: z.enum(['pickup', 'delivery']),
  withFlocking: z.boolean(),
  flocking: orderFlockingSchema.nullable(),
});
type ProductOrderDraft = z.infer<typeof schema>;

function storageKey(productId: string) {
  return 'gainde-order-draft:' + productId;
}

export function readProductOrderDraft(product: PublicProduct): ProductOrderDraft {
  const defaultColor = product.colors.length === 1 ? product.colors[0] : '';
  const defaults: ProductOrderDraft = {
    size: '',
    color: defaultColor,
    quantity: '1',
    kid: false,
    age: '',
    edition: 'fan',
    fulfillment: 'pickup',
    withFlocking: false,
    flocking: null,
  };
  try {
    const stored = sessionStorage.getItem(storageKey(product.id));
    if (!stored) return defaults;
    const result = schema.safeParse(JSON.parse(stored));
    if (!result.success) return defaults;
    const draft = result.data;
    const jersey = product.category === 'maillots';
    const withFlocking = Boolean(
      draft.withFlocking &&
      jersey &&
      product.flockingPriceXof &&
      product.media.some(({ view }) => view === 'back'),
    );
    return {
      ...draft,
      size: product.sizes.includes(draft.size) ? draft.size : '',
      color: product.colors.includes(draft.color) ? draft.color : defaultColor,
      kid: Boolean(draft.kid && jersey && product.kidsEnabled),
      age: /^(?:[2-9]|1[0-2])$/.test(draft.age) ? draft.age : '',
      edition: jersey && product.playerPriceXof ? draft.edition : 'fan',
      withFlocking,
      flocking: withFlocking ? draft.flocking : null,
    };
  } catch {
    return defaults;
  }
}

export function writeProductOrderDraft(productId: string, draft: ProductOrderDraft | null) {
  try {
    if (draft) sessionStorage.setItem(storageKey(productId), JSON.stringify(draft));
    else sessionStorage.removeItem(storageKey(productId));
  } catch {
    // A browser that blocks session storage can still use the product form.
  }
}

export type { ProductOrderDraft };
