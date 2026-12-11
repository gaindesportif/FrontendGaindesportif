import { z } from 'zod';
import { lightLettering, matchJerseyColor } from '@/components/catalogue/jersey-preview-assets';
import { reviewSummarySchema } from './catalogue';

export const deliveryTimeLabel = 'Livraison sous 24 h après confirmation de la commande.';

export const regions = [
  'Dakar',
  'Diourbel',
  'Fatick',
  'Kaffrine',
  'Kaolack',
  'Kédougou',
  'Kolda',
  'Louga',
  'Matam',
  'Saint-Louis',
  'Sédhiou',
  'Tambacounda',
  'Thiès',
  'Ziguinchor',
] as const;

export const contactForm = {
  phone: z
    .string()
    .trim()
    .min(8)
    .max(35)
    .regex(/^[+\d\s().-]+$/),
  region: z.enum(regions),
  locality: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[^<>\p{Cc}]+$/u),
};

export function readContact(fields: FormData) {
  return Object.fromEntries(
    Object.keys(contactForm).map((name) => [name, String(fields.get(name) ?? '').trim()]),
  );
}

export const placementSchema = z.strictObject({
  x: z.number().int().min(25).max(75),
  y: z.number().int().min(20).max(80),
});
const flockingInkSchema = z.enum(['blanc', 'noir', 'or', 'rouge', 'bleu', 'vert']);
export type FlockingInk = z.infer<typeof flockingInkSchema>;
export const flockingInkColors = flockingInkSchema.options;
export const flockingInks: Record<FlockingInk, { label: string; fill: string; outline: string }> = {
  blanc: { label: 'Blanc', fill: '#fffdf4', outline: '#26312b' },
  noir: { label: 'Noir', fill: '#161917', outline: '#fafaf2' },
  or: { label: 'Doré', fill: '#e8bd51', outline: '#46350e' },
  rouge: { label: 'Rouge', fill: '#c51f30', outline: '#fff4e7' },
  bleu: { label: 'Bleu', fill: '#163ba8', outline: '#f2f6ff' },
  vert: { label: 'Vert foncé', fill: '#103d2b', outline: '#f3faf4' },
};

export const orderFlockingSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .max(24)
    .regex(/^(?=.*\p{L})[\p{L}\p{M} .'’\-]+$/u),
  number: z.string().regex(/^\d{1,2}$/),
  inkColor: flockingInkSchema.optional(),
  namePosition: placementSchema,
  numberPosition: placementSchema,
});
export type Placement = z.infer<typeof placementSchema>;
export type OrderFlocking = z.infer<typeof orderFlockingSchema>;
export function usesLightFlocking(color: string | null | undefined) {
  const jerseyColor = color && matchJerseyColor(color);
  if (jerseyColor) return jerseyColor.lettering === lightLettering;
  return /noir|black|navy|marine|fonc[eé]|vert|rouge|violet|bleu/i.test(color ?? '');
}

export const defaultFlocking = {
  name: '',
  number: '',
  namePosition: { x: 50, y: 35 },
  numberPosition: { x: 50, y: 56 },
};

const photo = z.url().refine((value) => {
  const url = new URL(value);
  return (
    url.protocol === 'https:' &&
    url.hostname === 'res.cloudinary.com' &&
    !url.username &&
    !url.password
  );
});

export const orderDetailsSchema = z.object({
  fulfillment: z.enum(['delivery', 'pickup']),
  edition: z.enum(['fan', 'player']).optional(),
  age: z.number().int().min(2).max(12).optional(),
  image: photo.nullable(),
  backImage: photo.nullable(),
  flocking: orderFlockingSchema.optional(),
  flockingPreviewColor: z.string().max(40).optional(),
  contact: z.object({
    displayName: z.string(),
    email: z.string(),
    phone: z.string(),
    region: z.string(),
    locality: z.string(),
  }),
});
export type OrderDetails = z.infer<typeof orderDetailsSchema>;
export const orderStatusSchema = z.enum([
  'prepared',
  'received',
  'preparing',
  'ready',
  'shipped',
  'delivered',
  'cancelled',
]);
export type OrderStatus = z.infer<typeof orderStatusSchema>;

export function orderSteps(fulfillment?: OrderDetails['fulfillment']) {
  if (!fulfillment)
    return [
      { id: 'prepared', label: 'Demande préparée' },
      { id: 'received', label: 'Commande confirmée' },
      { id: 'shipped', label: 'Produit expédié', optional: true },
      { id: 'delivered', label: 'Commande remise' },
    ] as const;
  const pickup = fulfillment === 'pickup';
  return [
    { id: 'prepared', label: 'Demande préparée' },
    { id: 'received', label: 'Commande confirmée' },
    { id: 'preparing', label: 'En préparation' },
    { id: pickup ? 'ready' : 'shipped', label: pickup ? 'Prête au retrait' : 'En livraison' },
    { id: 'delivered', label: pickup ? 'Retirée' : 'Livrée' },
  ] as const;
}

export const reviewsSchema = reviewSummarySchema.extend({
  items: z
    .array(
      z.object({
        rating: z.number().int().min(1).max(5),
        comment: z.string().max(1000),
        authorName: z.string().max(100).optional(),
        createdAt: z.string(),
      }),
    )
    .max(30),
});
