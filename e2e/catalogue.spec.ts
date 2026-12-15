import { test, expect, type Page } from './fixtures';
import AxeBuilder from '@axe-core/playwright';

// Données de recette synthétiques : aucun produit ni tarif ajouté au vrai catalogue.
const product = {
  id: 'b444821f-5220-43c0-99a1-5fb80f3a3e7b',
  slug: 'produit-test',
  name: 'Maillot de recette technique',
  description: 'Produit synthétique pour la recette locale.\nAucune annonce commerciale réelle.',
  category: 'maillots',
  stockQuantity: 100,
  priceXof: 10000,
  flockingPriceXof: 2000,
  playerPriceXof: 15000,
  kidsEnabled: true,
  sizes: ['M', 'L'],
  colors: ['Vert', 'Blanc'],
  availability: 'on_request',
  status: 'published',
  media: [
    {
      id: 'test-image',
      type: 'image',
      url: 'https://res.cloudinary.com/gainde-test/image/upload/recette.webp',
      alt: 'Photo de recette technique',
      position: 0,
      view: 'front',
    },
    {
      id: 'test-detail',
      type: 'image',
      url: 'https://res.cloudinary.com/gainde-test/image/upload/detail.webp',
      alt: 'Détail de recette technique',
      position: 1,
      view: 'back',
    },
  ],
  createdAt: '2026-10-19T00:00:00.000Z',
  updatedAt: '2026-10-19T00:00:00.000Z',
};

async function mockImages(page: Page) {
  await page.route('https://res.cloudinary.com/**/image/upload/**', (route) =>
    route.fulfill({ path: 'public/images/senegal-vert.webp', contentType: 'image/webp' }),
  );
}

test('boutique : liste réelle simulée, filtres envoyés au serveur et pagination', async ({
  page,
}) => {
  await mockImages(page);
  const queries: URLSearchParams[] = [];
  await page.route('**/api/catalogue?*', (route) => {
    const query = new URL(route.request().url()).searchParams;
    queries.push(query);
    return route.fulfill({
      json: { items: [product], total: 25, page: Number(query.get('page')), pageSize: 24 },
    });
  });
  await page.goto('/boutique');
  await expect(page.getByTestId('catalogue-card')).toHaveCount(1);
  await expect(page.getByText(/10\s000 F CFA/)).toBeVisible();
  const image = page.getByRole('img', { name: 'Photo de recette technique' });
  await expect(image).toHaveAttribute('src', product.media[0].url);
  expect(await image.getAttribute('src')).not.toContain('/_next/image');
  await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
  const search = page.getByRole('dialog', { name: 'Rechercher un produit', exact: true });
  await search.getByRole('searchbox', { name: 'Rechercher un produit' }).fill('maillot');
  await search.getByRole('button', { name: 'Voir tous les résultats', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Effacer la recherche maillot', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('group', { name: 'Catégories de la boutique' })
    .getByRole('button', { name: 'Maillots', exact: true })
    .click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('maillot');
  await expect.poll(() => queries.at(-1)?.get('category')).toBe('maillots');
  await expect(page.getByRole('button', { name: 'Suivant', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Suivant', exact: true }).click();
  await expect(page.getByText('Page 2 sur 2')).toBeVisible();
  expect(queries.at(-1)?.get('page')).toBe('2');
  await page.getByRole('link', { name: `Voir ${product.name}`, exact: true }).click();
  await expect(page).toHaveURL(/boutique\/produit-test$/);
});

test('boutique : panne, reprise et catalogue vide distincts', async ({ page }) => {
  let available = false;
  await page.route('**/api/catalogue?*', (route) =>
    route.fulfill(
      available
        ? { json: { items: [], total: 0, page: 1, pageSize: 24 } }
        : { status: 503, json: { message: 'Panne simulée' } },
    ),
  );
  await page.goto('/boutique');
  await expect(page.getByRole('heading', { name: 'La boutique fait une pause.' })).toBeVisible();
  await expect(page.getByTestId('catalogue-card')).toHaveCount(0);
  available = true;
  await page.getByRole('button', { name: 'Réessayer', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Les premières pièces arrivent ici.' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'La boutique fait une pause.' }),
  ).not.toBeVisible();
  await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
  const search = page.getByRole('dialog', { name: 'Rechercher un produit', exact: true });
  await search.getByRole('searchbox', { name: 'Rechercher un produit' }).fill('introuvable');
  await search.getByRole('button', { name: 'Voir tous les résultats', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Aucun produit pour cette recherche.' }),
  ).toBeVisible();
});

const fixtureCustomer = {
  id: 'a444821f-5220-43c0-99a1-5fb80f3a3e7b',
  email: 'customer@example.test',
  displayName: 'Test Boutique',
  createdAt: product.createdAt,
  emailVerifiedAt: null,
  phone: '+221770000000',
  region: 'Dakar',
  locality: 'Quartier de recette',
};

async function signInFixture(page: Page, signedIn = true) {
  await page.route('**/api/customer/history', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/customer/wishlist', (route) => route.fulfill({ json: { items: [] } }));
  await page.route('**/api/customer/config', (route) =>
    route.fulfill({ json: { emailEnabled: false } }),
  );
  await page.route('**/api/customer/auth/me', (route) =>
    route.fulfill(signedIn ? { json: { user: fixtureCustomer } } : { status: 401, json: {} }),
  );
  await page.route('**/api/customer/auth/login', (route) => {
    signedIn = true;
    return route.fulfill({ json: { user: fixtureCustomer } });
  });
}

test('fiche : recto, verso et zoom accessible', async ({ page, isMobile }) => {
  await mockImages(page);
  await page.route('**/api/catalogue/produit-test', (route) => route.fulfill({ json: product }));
  await page.goto('/boutique/produit-test');
  await expect(page.getByRole('heading', { name: product.name, exact: true })).toBeVisible();
  const back = page.getByRole('button', { name: 'Voir le verso', exact: true });
  await back.press('Enter');
  await expect(back).toHaveAttribute('aria-pressed', 'true');
  const gallery = page.getByRole('group', { name: 'Galerie du produit' });
  const image = gallery.getByRole('img', { name: 'Détail de recette technique' });
  await expect(image).toHaveAttribute('src', product.media[1].url);
  if (!isMobile) {
    await image.hover();
    await expect(image).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
  }
  const zoom = gallery.getByRole('button', { name: 'Agrandir la photo' });
  await zoom.click();
  await expect(zoom).not.toBeVisible();
  const closed = gallery.getByRole('button', { name: 'Réduire le zoom' });
  await expect(closed).toHaveAttribute('aria-pressed', 'true');
  await closed.press('Escape');
  await expect(zoom).toHaveAttribute('aria-pressed', 'false');
  await gallery.getByRole('button', { name: 'Voir le recto' }).click();
  await expect(gallery.getByRole('img', { name: product.media[0].alt })).toHaveAttribute(
    'src',
    product.media[0].url,
  );
});

test('fiche : la vague verte de sélection fonctionne au survol et au clavier', async ({
  page,
}, testInfo) => {
  await mockImages(page);
  await page.route('**/api/catalogue/produit-test', (route) => route.fulfill({ json: product }));
  await page.goto('/boutique/produit-test');
  const favorite = page.getByRole('button', { name: `Ajouter ${product.name} à ma sélection` });
  await expect(favorite).toBeEnabled();
  const wave = () => favorite.evaluate((node) => getComputedStyle(node, '::after').transform);
  const resting = await wave();
  expect(resting).not.toBe('none');
  if (testInfo.project.name === 'desktop') {
    await favorite.hover();
  } else {
    await page.keyboard.press('Tab');
    await favorite.focus();
  }
  await expect.poll(wave).not.toBe(resting);
  await expect(favorite).toHaveCSS('color', 'rgb(255, 255, 255)');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect
    .poll(() => favorite.evaluate((node) => getComputedStyle(node, '::after').transitionDuration))
    .toBe('0s');
});

test('boutique : cinq étoiles sur chaque produit et accès aux avis au choix du client', async ({
  page,
  isMobile,
}) => {
  await mockImages(page);
  const rated = { ...product, reviewSummary: { average: 4.5, total: 2 } };
  const unrated = {
    ...product,
    id: '5f33808a-3be9-4282-b5a5-969a75bfcf87',
    name: 'Maillot de recette sans avis',
    slug: 'produit-sans-avis',
    reviewSummary: { average: null, total: 0 },
  };
  await page.route('**/api/catalogue?*', (route) =>
    route.fulfill({ json: { items: [rated, unrated], total: 2, page: 1, pageSize: 24 } }),
  );
  await page.route('**/api/catalogue/produit-test', (route) => route.fulfill({ json: rated }));
  let reviewRequests = 0;
  await page.route('**/api/catalogue/produit-test/reviews', (route) => {
    reviewRequests++;
    return route.fulfill({
      json: {
        ...rated.reviewSummary,
        items: [
          { rating: 5, comment: 'Premier avis de recette.', createdAt: product.createdAt },
          { rating: 4, comment: 'Deuxième avis de recette.', createdAt: product.createdAt },
        ],
      },
    });
  });
  await page.goto('/boutique');
  const ratedLink = page.getByRole('link', { name: `Voir les avis pour ${rated.name}` });
  const emptyLink = page.getByRole('link', { name: `Voir les avis pour ${unrated.name}` });
  await expect(ratedLink).toHaveAccessibleDescription(/4,5\/5.*2 avis/);
  await expect(emptyLink).toHaveAccessibleDescription('Aucun avis');
  await expect(ratedLink.locator('svg.lucide-star:not([fill="currentColor"])')).toHaveCount(5);
  await expect(emptyLink.locator('svg[fill="currentColor"]').first()).toHaveCSS(
    'clip-path',
    'inset(0px 100% 0px 0px)',
  );
  expect(reviewRequests).toBe(0);
  if (isMobile) await ratedLink.tap();
  else await ratedLink.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Avis sur ce produit' });
  await expect(dialog.getByText('Premier avis de recette.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Voir les avis', exact: true }),
  ).toHaveAccessibleDescription(/4,5\/5.*2 avis/);
  expect(reviewRequests).toBe(1);
});

test('fiche : les avis s’ouvrent devant la galerie et restent lisibles en défilant', async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 680 });
  await mockImages(page);
  await page.route('**/api/catalogue/produit-test', (route) => route.fulfill({ json: product }));
  const reviews = Array.from({ length: 16 }, (_, index) => ({
    rating: index % 2 === 0 ? 5 : 4,
    comment: `Commentaire de recette ${index + 1}.`,
    createdAt: product.createdAt,
  }));
  await page.route('**/api/catalogue/produit-test/reviews', (route) =>
    route.fulfill({ json: { total: reviews.length, average: 4.5, items: reviews } }),
  );
  await page.goto('/boutique/produit-test');
  const trigger = page.getByRole('button', { name: 'Voir les avis', exact: true });
  if (isMobile) await trigger.tap();
  else await trigger.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Avis sur ce produit' });
  const close = dialog.getByRole('button', { name: 'Fermer', exact: true });
  await expect(dialog).toBeInViewport({ ratio: 0.98 });
  await expect(dialog.getByRole('heading', { name: product.name })).toBeVisible();
  await expect(dialog.getByText('16 avis', { exact: true })).toBeVisible();
  const average = dialog.getByRole('img', { name: '4,5 sur 5', exact: true });
  await expect(average.locator('svg').last()).toHaveCSS('clip-path', 'inset(0px 50% 0px 0px)');
  await expect(dialog.getByRole('listitem')).toHaveCount(reviews.length);
  await expect(close).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('region', { name: 'Avis clients' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(dialog.getByText('Commentaire de recette 16.')).toBeInViewport();
  await expect(close).toBeInViewport();
  expect(
    (
      await new AxeBuilder({ page })
        .include('dialog[open]')
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  if (isMobile) await close.tap();
  else await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  if (!isMobile) await expect(trigger).toBeFocused();
});

test('fiche : avis nominatifs et fermeture après enregistrement réussi', async ({ page }) => {
  await mockImages(page);
  await signInFixture(page);
  await page.route('**/api/catalogue/produit-test', (route) => route.fulfill({ json: product }));
  let unavailable = true;
  let failSave = false;
  const reviews: { rating: number; comment: string; createdAt: string; authorName: string }[] = [];
  await page.route(`**/api/customer/reviews/${product.id}`, (route) =>
    route.fulfill({ json: { eligible: true, review: reviews[0] ?? null } }),
  );
  await page.route('**/api/catalogue/produit-test/reviews', (route) =>
    route.fulfill(
      unavailable
        ? { status: 503, json: { message: 'Service indisponible' } }
        : {
            json: { total: reviews.length, average: reviews[0]?.rating ?? null, items: reviews },
          },
    ),
  );
  await page.route('**/api/customer/reviews', (route) => {
    const { productId, rating, comment } = route.request().postDataJSON();
    expect(productId).toBe(product.id);
    if (failSave) return route.fulfill({ status: 503, json: { message: 'Service indisponible' } });
    reviews[0] = {
      rating,
      comment,
      createdAt: product.createdAt,
      authorName: fixtureCustomer.displayName,
    };
    return route.fulfill({ status: 201, json: { ok: true } });
  });
  await page.goto('/boutique/produit-test');
  const trigger = page.getByRole('button', { name: 'Voir les avis', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Avis sur ce produit' });
  await expect(dialog.getByRole('alert')).toContainText('momentanément indisponibles');
  unavailable = false;
  await dialog.getByRole('button', { name: 'Réessayer', exact: true }).click();
  await expect(dialog.getByText('Aucun avis', { exact: false })).toBeVisible();
  await dialog.getByText('Donner ou modifier mon avis').click();
  await dialog.getByRole('radio', { name: '5 étoiles', exact: true }).check();
  await dialog.getByLabel('Commentaire public (facultatif)').fill('Avis de recette synthétique.');
  await dialog.getByRole('button', { name: 'Publier mon avis' }).click();
  await expect(dialog).toBeHidden();
  const feedback = page.getByRole('status').filter({ hasText: 'Merci pour votre avis !' });
  await expect(feedback).toBeInViewport({ ratio: 1 });
  await expect(feedback).toContainText('Votre avis a été publié.');
  await expect(trigger).toHaveAccessibleDescription(/5\/5.*1 avis/);
  await page.getByRole('button', { name: 'Fermer le message de confirmation' }).press('Enter');
  await expect(feedback).toHaveCount(0);
  await trigger.click();
  await expect(dialog.getByRole('listitem')).toContainText('Avis de recette synthétique.');
  await expect(dialog.getByRole('listitem').getByText(fixtureCustomer.displayName)).toBeVisible();
  await dialog.getByText('Donner ou modifier mon avis').click();
  await dialog.getByRole('radio', { name: '4 étoiles', exact: true }).check();
  const comment = dialog.getByLabel('Commentaire public (facultatif)');
  await comment.fill('Avis modifié.');
  failSave = true;
  await dialog.getByRole('button', { name: 'Enregistrer mon avis' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Service indisponible');
  await expect(page.getByText('Merci pour votre avis !')).toHaveCount(0);
  await expect(comment).toHaveValue('Avis modifié.');
  failSave = false;
  await dialog.getByRole('button', { name: 'Enregistrer mon avis' }).click();
  await expect(dialog).toBeHidden();
  await expect(feedback).toBeInViewport({ ratio: 1 });
  await expect(feedback).toContainText('Votre avis a été mis à jour.');
  await expect(trigger).toHaveAccessibleDescription(/4\/5.*1 avis/);
});

test('fiche maillot : le flocage et les options survivent à la connexion et suivent la commande', async ({
  page,
  context,
  isMobile,
}) => {
  await mockImages(page);
  await signInFixture(page, false);
  await page.route('**/api/catalogue/produit-test', (route) => route.fulfill({ json: product }));
  await context.route('https://wa.me/**', (route) => route.fulfill({ body: 'WhatsApp simulé' }));
  const attempts: Record<string, unknown>[] = [];
  const flockingShareToken = 's'.repeat(43);
  await page.route('**/api/customer/requests/checkout', (route) => {
    attempts.push(route.request().postDataJSON());
    return route.fulfill(
      attempts.length === 1
        ? { status: 503, json: { message: 'Réseau de recette indisponible' } }
        : {
            status: 201,
            json: {
              id: 'b444821f-5220-43c0-99a1-5fb80f3a3e7b',
              unitPriceXof: 17000,
              flockingShareToken,
            },
          },
    );
  });
  await page.goto('/boutique/produit-test');
  await page.getByLabel('Coupe').selectOption('kid');
  const sizes = page.getByRole('group', { name: 'Taille enfant' });
  await expect(sizes.getByRole('radio')).toHaveCount(11);
  await expect(sizes.getByRole('radio', { name: '2 ans', exact: true })).toBeVisible();
  await sizes.getByRole('radio', { name: '12 ans', exact: true }).check();
  await page.getByLabel('Version du maillot').selectOption('player');
  await page.getByLabel('Couleur', { exact: true }).selectOption('Vert');
  await page.getByLabel('Quantité', { exact: true }).fill('2');
  const fulfillment = page.getByLabel('Remise de la commande');
  const deliveryTime = 'Livraison sous 24 h après confirmation de la commande.';
  await expect(page.getByText(deliveryTime)).toHaveCount(0);
  await fulfillment.selectOption('delivery');
  await expect(fulfillment).toHaveAccessibleDescription(deliveryTime);
  await expect(page.getByText(deliveryTime)).toBeVisible();
  const options = page.getByRole('group', { name: 'Personnalisation' });
  const withoutFlocking = options.getByRole('radio', { name: /Sans flocage/ });
  const withFlocking = options.getByRole('radio', { name: /Avec flocage/ });
  const withFlockingCard = options.locator('label').filter({ hasText: 'Avec flocage' });
  const withoutFlockingCard = options.locator('label').filter({ hasText: 'Sans flocage' });
  await expect(withoutFlocking).toBeChecked();
  await expect(withoutFlockingCard).toHaveCSS('background-color', 'rgb(18, 59, 44)');
  await expect(withFlockingCard).toHaveCSS('background-color', 'rgb(255, 253, 247)');
  await expect(withFlockingCard).toContainText(/2\s000 F CFA/);
  if (isMobile) {
    await withFlockingCard.tap();
  } else {
    await page.getByLabel('Version du maillot').focus();
    await page.keyboard.press('Tab');
    await expect(withoutFlocking).toBeFocused();
    await expect(withoutFlockingCard).toHaveCSS('outline-width', '2px');
    await withoutFlocking.press('ArrowRight');
  }
  await expect(withFlocking).toBeChecked();
  await expect(withFlockingCard).toHaveCSS('background-color', 'rgb(18, 59, 44)');
  const editor = page.getByRole('dialog', { name: 'Personnaliser le flocage' });
  await expect(editor).toBeVisible();
  await expect
    .poll(() =>
      editor.evaluate((dialog) => {
        const { x, y, width, height } = dialog.getBoundingClientRect();
        return Math.max(
          Math.abs(x + width / 2 - innerWidth / 2),
          Math.abs(y + height / 2 - innerHeight / 2),
        );
      }),
    )
    .toBeLessThan(2);
  await expect(editor.getByRole('img', { name: 'Verso du maillot' })).toBeInViewport({
    ratio: 0.95,
  });
  const nameInput = page.getByLabel('Nom à floquer');
  await expect(nameInput).toHaveAttribute('autocapitalize', 'none');
  await nameInput.fill('sidy Ndiaye');
  await page.getByLabel('Numéro', { exact: true }).fill('07');
  await expect(page.getByRole('img', { name: 'Verso du maillot' })).toHaveAttribute(
    'src',
    product.media[1].url,
  );
  const number = page.getByRole('button', { name: 'Position du numéro' });
  const name = page.getByRole('button', { name: 'Position du nom' });
  await expect(name).toHaveText('sidy Ndiaye');
  await expect(name).toHaveCSS('text-transform', 'none');
  const inks = page.getByRole('group', { name: 'Couleur du flocage' });
  await expect(inks.getByRole('radio', { name: 'Blanc' })).toBeChecked();
  await inks.getByRole('radio', { name: 'Doré' }).check();
  await expect(number).toHaveCSS('color', 'rgb(232, 189, 81)');
  await expect(name).toHaveCSS('color', 'rgb(232, 189, 81)');
  if (isMobile) {
    const touch = await context.newCDPSession(page);
    for (const layer of [number, name]) {
      await layer.scrollIntoViewIfNeeded();
      const { x, y, width, height } = (await layer.boundingBox())!;
      const start = { x: x + width / 2, y: y + height / 2 };
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ ...start, x: layer === number ? start.x + 25 : start.x - 25 }],
      });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(layer).not.toHaveAttribute('style', /left: 50%/);
    }
    await touch.detach();
  } else {
    await number.press('Shift+ArrowRight');
    await expect(number).toHaveAttribute('style', /left: 55%/);
    await expect(name).toHaveAttribute('style', /left: 50%/);
    await name.press('ArrowLeft');
    await expect(name).toHaveAttribute('style', /left: 49%/);
    await expect(number).toHaveAttribute('style', /left: 55%/);
  }
  const numberPosition = await number.getAttribute('style');
  const namePosition = await name.getAttribute('style');
  await inks.getByRole('radio', { name: 'Rouge' }).check();
  await expect(number).toHaveCSS('color', 'rgb(197, 31, 48)');
  await expect(name).toHaveCSS('color', 'rgb(197, 31, 48)');
  expect(await number.getAttribute('style')).toBe(numberPosition);
  expect(await name.getAttribute('style')).toBe(namePosition);
  await editor.getByRole('button', { name: 'Appliquer le flocage' }).click();
  await expect(editor).toBeHidden();
  await expect(page.getByRole('button', { name: /Modifier · sidy Ndiaye · N° 07/ })).toBeVisible();
  const pair = page.getByRole('group', { name: 'Recto et verso personnalisés' });
  await expect(pair.getByRole('img', { name: 'Recto du maillot' })).toHaveAttribute(
    'src',
    product.media[0].url,
  );
  await expect(pair.getByRole('img', { name: 'Verso du maillot' })).toHaveAttribute(
    'src',
    product.media[1].url,
  );
  await expect(pair.getByText('sidy Ndiaye', { exact: true })).toHaveAttribute(
    'style',
    namePosition!,
  );
  await expect(pair.getByText('07', { exact: true })).toHaveAttribute('style', numberPosition!);

  await page.getByRole('link', { name: 'Se connecter pour commander' }).click();
  await expect(page).toHaveURL(/compte\/connexion/);
  await page.getByLabel('Adresse e-mail').fill(fixtureCustomer.email);
  await page.locator('input[name="password"]').fill('recette-commande');
  await page.getByRole('button', { name: 'Me connecter', exact: true }).click();
  await expect(page).toHaveURL(/\/boutique\/produit-test$/);
  await expect(page.getByLabel('Coupe')).toHaveValue('kid');
  await expect(sizes.getByRole('radio', { name: '12 ans', exact: true })).toBeChecked();
  await expect(page.getByLabel('Version du maillot')).toHaveValue('player');
  await expect(page.getByLabel('Couleur', { exact: true })).toHaveValue('Vert');
  await expect(page.getByLabel('Quantité', { exact: true })).toHaveValue('2');
  await expect(fulfillment).toHaveValue('delivery');
  await expect(pair.getByText('sidy Ndiaye', { exact: true })).toHaveAttribute(
    'style',
    namePosition!,
  );
  await expect(pair.getByText('07', { exact: true })).toHaveAttribute('style', numberPosition!);
  await expect(pair.getByText('sidy Ndiaye', { exact: true })).toHaveCSS(
    'color',
    'rgb(197, 31, 48)',
  );
  const gallery = page.getByRole('group', { name: 'Galerie du produit' });
  await gallery.getByRole('button', { name: 'Voir le verso', exact: true }).press('Enter');
  await gallery.getByRole('button', { name: 'Agrandir la photo' }).click();
  const customBack = gallery.getByRole('img', { name: 'Verso du maillot' });
  await expect(customBack.locator('..')).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
  await expect(customBack).toHaveCSS('transform', 'none');
  await gallery.getByRole('button', { name: 'Recto et verso' }).click();
  await expect(pair).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByText(/Sous-total produits/)).toHaveText(/34\s000 F CFA/);
  const order = page.getByTestId('product-whatsapp');
  await order.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Réseau de recette' })).toBeVisible();
  await order.click();
  const whatsapp = page.getByRole('link', { name: 'Ouvrir WhatsApp' });
  await expect(whatsapp).toBeVisible();
  expect(attempts[0].requestKey).toBe(attempts[1].requestKey);
  expect(attempts[1]).toMatchObject({
    age: 12,
    quantity: 2,
    edition: 'player',
    fulfillment: 'delivery',
    flocking: { name: 'sidy Ndiaye', number: '07', inkColor: 'rouge' },
  });
  expect(attempts[1]).not.toHaveProperty('priceXof');
  const message = new URL((await whatsapp.getAttribute('href'))!).searchParams.get('text');
  expect(message).toContain('Taille enfant : 12 ans');
  expect(message).toContain('Livraison à Quartier de recette, Dakar');
  expect(message).toContain(deliveryTime);
  expect(message).toContain('Flocage : sidy Ndiaye · N° 07');
  expect(message).toContain('Couleur du flocage : Rouge');
  expect(message).toContain(`Photo : ${product.media[0].url}`);
  expect(message).toContain(
    `Verso avec flocage : ${new URL(`/fournisseur/flocage/${flockingShareToken}`, page.url()).href}`,
  );
});

test('fiche maillot historique : le flocage attend la photo du verso', async ({ page }) => {
  await mockImages(page);
  await page.route('**/api/catalogue/produit-test', (route) =>
    route.fulfill({ json: { ...product, media: [product.media[0]] } }),
  );
  await page.goto('/boutique/produit-test');
  await expect(page.getByRole('radio', { name: /Avec flocage/ })).toHaveCount(0);
  await expect(page.getByText(/photo du verso/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Se connecter pour commander' })).toBeVisible();
});

test('fiche : le flocage est réservé aux maillots', async ({ page }) => {
  await mockImages(page);
  await page.route('**/api/catalogue/produit-test', (route) =>
    route.fulfill({ json: { ...product, category: 't-shirts-polos' } }),
  );
  await page.goto('/boutique/produit-test');
  await expect(page.getByRole('heading', { name: product.name, exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Flocage' })).toHaveCount(0);
});

test('fiche : les dix photos restent consultables au clavier et sur mobile', async ({ page }) => {
  await mockImages(page);
  const media = Array.from({ length: 10 }, (_, i) => ({
    ...product.media[0],
    id: `photo-${i + 1}`,
    alt: `Vue ${i + 1}`,
    position: i,
    view: i === 0 ? 'front' : null,
  }));
  await page.route('**/api/catalogue/produit-test', (route) =>
    route.fulfill({ json: { ...product, media } }),
  );
  await page.goto('/boutique/produit-test');
  await expect(page.getByRole('heading', { name: product.name, exact: true })).toBeVisible();
  const last = page.getByRole('button', { name: 'Voir la photo 10 : Vue 10', exact: true });
  await last.focus();
  await page.keyboard.press('Enter');
  await expect(last).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('main').locator('img').first()).toHaveAttribute('alt', 'Vue 10');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('fiche : disponibilité, retrait et panne gardent des comportements distincts', async ({
  page,
}) => {
  await mockImages(page);
  let status: 'unavailable' | 'missing' | 'error' = 'unavailable';
  await page.route('**/api/catalogue/produit-test', (route) =>
    route.fulfill(
      status === 'unavailable'
        ? { json: { ...product, availability: 'unavailable' } }
        : { status: status === 'missing' ? 404 : 503, json: { message: 'État simulé' } },
    ),
  );
  await page.goto('/boutique/produit-test');
  await expect(
    page.getByText(
      'Ce produit ne peut pas faire l’objet d’une demande de commande pour le moment.',
    ),
  ).toBeVisible();
  await expect(page.getByTestId('product-whatsapp')).toHaveCount(0);
  status = 'missing';
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Ce produit n’est plus proposé.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Réessayer', exact: true })).toHaveCount(0);
  status = 'error';
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Le produit est momentanément inaccessible.' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Réessayer', exact: true })).toBeVisible();
});

test('boutique et fiche : accessibilité et absence de débordement', async ({ page }) => {
  await mockImages(page);
  await page.route('**/api/catalogue?*', (route) =>
    route.fulfill({ json: { items: [product], total: 1, page: 1, pageSize: 24 } }),
  );
  await page.route('**/api/catalogue/produit-test', (route) => route.fulfill({ json: product }));
  for (const path of ['/boutique', '/boutique/produit-test']) {
    await page.goto(path);
    await expect(page.getByText(/10\s000 F CFA/).first()).toBeVisible();
    const accessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      accessibility.violations,
      `${path}: ${JSON.stringify(accessibility.violations.map((item) => item.id))}`,
    ).toEqual([]);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${path} à ${width}px`,
      ).toBe(true);
    }
  }
});

test('accueil : publications du catalogue, catégories, fiche et retrait', async ({ page }) => {
  await mockImages(page);
  let withdrawn = false;
  const queries: URLSearchParams[] = [];
  await page.route('**/api/catalogue?*', (route) => {
    const query = new URL(route.request().url()).searchParams;
    queries.push(query);
    const items = withdrawn
      ? []
      : query.get('category')
        ? [product]
        : Array.from({ length: 5 }, (_, index) => ({
            ...product,
            id: `recette-${index}`,
            slug: `recette-${index}`,
            name: `Publication de recette ${index + 1}`,
          }));
    return route.fulfill({ json: { items, total: items.length, page: 1, pageSize: 24 } });
  });
  await page.route('**/api/catalogue/produit-test', (route) => route.fulfill({ json: product }));
  await page.goto('/accueil');
  const selection = page.locator('#collections');
  await expect(selection.getByTestId('catalogue-card')).toHaveCount(4);
  await expect(selection.getByText('Publication de recette 5', { exact: true })).toHaveCount(0);
  await selection.getByRole('button', { name: 'Maillots', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(selection.getByTestId('catalogue-card')).toHaveCount(1);
  expect(queries.at(-1)?.get('category')).toBe('maillots');
  await expect(selection.getByRole('img', { name: 'Photo de recette technique' })).toHaveAttribute(
    'src',
    product.media[0].url,
  );
  await expect(selection.getByText(/10\s000 F CFA/)).toBeVisible();
  await selection.getByRole('link', { name: `Voir ${product.name}`, exact: true }).click();
  await expect(page).toHaveURL(/boutique\/produit-test$/);
  await expect(page.getByRole('heading', { name: product.name, exact: true })).toBeVisible();
  withdrawn = true;
  await page.goto('/accueil');
  await expect(
    selection.getByRole('heading', { name: 'Les premières pièces arrivent ici.' }),
  ).toBeVisible();
  await expect(selection.getByTestId('catalogue-card')).toHaveCount(0);
  await expect(selection.locator('.product-card')).toHaveCount(0);
});

test('accueil : erreur, reprise, données refusées et accessibilité de la sélection', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockImages(page);
  let mode: 'error' | 'ready' | 'draft' = 'error';
  await page.route('**/api/catalogue?*', (route) =>
    route.fulfill(
      mode === 'error'
        ? { status: 503, json: { message: 'Panne de recette' } }
        : {
            json: {
              items: [{ ...product, status: mode === 'draft' ? 'draft' : 'published' }],
              total: 1,
              page: 1,
              pageSize: 24,
            },
          },
    ),
  );
  await page.goto('/accueil');
  const selection = page.locator('#collections');
  await expect(
    selection.getByRole('heading', { name: 'Les produits font une pause.' }),
  ).toBeVisible();
  await expect(selection.getByTestId('catalogue-card')).toHaveCount(0);
  mode = 'ready';
  await selection.getByRole('button', { name: 'Réessayer', exact: true }).click();
  await expect(selection.getByTestId('catalogue-card')).toHaveCount(1);
  const accessibility = await new AxeBuilder({ page })
    .include('#collections')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `accueil à ${width}px`,
    ).toBe(true);
  }
  mode = 'draft';
  await page.reload();
  await expect(
    selection.getByRole('heading', { name: 'Les produits font une pause.' }),
  ).toBeVisible();
  await expect(selection.getByTestId('catalogue-card')).toHaveCount(0);
});

test('fiche : le choix de taille explique pourquoi le bouton de commande est désactivé', async ({
  page,
}) => {
  await mockImages(page);
  await signInFixture(page);
  await page.route('**/api/catalogue/produit-test', (route) => route.fulfill({ json: product }));
  await page.goto('/boutique/produit-test');
  await page.getByLabel('Couleur', { exact: true }).selectOption('Vert');
  const order = page.getByTestId('product-whatsapp');
  const sizes = page.getByRole('group', { name: 'Taille', exact: true });
  const adultHint = page.getByRole('link', { name: 'Choisissez une taille', exact: true });
  await expect(adultHint).toBeVisible();
  await expect(order).toBeDisabled();
  await expect(order).toHaveAccessibleDescription('Choisissez une taille pour commander.');
  await adultHint.press('Enter');
  await expect(sizes).toBeFocused();
  await sizes.getByRole('radio', { name: 'M', exact: true }).check();
  await expect(adultHint).toHaveCount(0);
  await expect(order).toBeEnabled();

  await page.getByLabel('Coupe', { exact: true }).selectOption('kid');
  const childHint = page.getByRole('link', { name: 'Choisissez une taille enfant', exact: true });
  await expect(childHint).toBeVisible();
  await expect(order).toBeDisabled();
  await expect(order).toHaveAccessibleDescription('Choisissez une taille enfant pour commander.');
  await page
    .getByRole('group', { name: 'Taille enfant', exact: true })
    .getByRole('radio', { name: '8 ans', exact: true })
    .check();
  await expect(childHint).toHaveCount(0);
  await expect(order).toBeEnabled();
});

test('fiche : stock affiché, quantité bornée et rupture sans demande WhatsApp', async ({
  page,
}) => {
  await mockImages(page);
  await signInFixture(page);
  let stockQuantity = 2;
  await page.route('**/api/catalogue/produit-test', (route) =>
    route.fulfill({
      json: {
        ...product,
        stockQuantity,
        availability: stockQuantity ? 'available' : 'unavailable',
      },
    }),
  );
  await page.goto('/boutique/produit-test');
  await expect(page.getByText('2 articles en stock au total', { exact: true })).toBeVisible();
  await page
    .getByRole('group', { name: 'Taille', exact: true })
    .getByRole('radio', { name: 'L', exact: true })
    .check();
  await page.getByLabel('Couleur', { exact: true }).selectOption('Vert');
  await page.getByRole('button', { name: 'Augmenter la quantité', exact: true }).click();
  await expect(page.getByLabel('Quantité', { exact: true })).toHaveValue('2');
  await expect(
    page.getByRole('button', { name: 'Augmenter la quantité', exact: true }),
  ).toBeDisabled();
  await page.getByLabel('Quantité', { exact: true }).fill('3');
  await expect(page.getByTestId('product-whatsapp')).toBeDisabled();
  await expect(
    page.getByText('Choisissez une quantité entière de 1 à 2.', { exact: true }),
  ).toBeVisible();
  await page.getByLabel('Quantité', { exact: true }).fill('2');
  await expect(page.getByTestId('product-whatsapp')).toBeVisible();
  stockQuantity = 0;
  await page.reload();
  await expect(page.getByText('Rupture de stock', { exact: true })).toBeVisible();
  await expect(page.getByTestId('product-whatsapp')).toHaveCount(0);
  await expect(page.getByLabel('Quantité', { exact: true })).toHaveCount(0);
});
