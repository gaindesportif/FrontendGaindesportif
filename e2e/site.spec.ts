import { test, expect } from './fixtures';
import AxeBuilder from '@axe-core/playwright';

test('entrée boutique, accueil accessible au menu et anciennes collections', async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/catalogue?*', (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 24 } }),
  );
  const entry = await page.request.get('/?category=maillots&q=recette', { maxRedirects: 0 });
  expect(entry.status()).toBe(307);
  expect(entry.headers().location).toBe('/boutique?category=maillots&q=recette');
  await page.goto('/');
  await expect(page).toHaveURL(/\/boutique$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Équipez-vous');
  await expect(page.getByRole('heading', { level: 1 })).not.toContainText('LA FIERTÉ');
  if (isMobile) await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
  const navigation = page.getByRole('navigation', {
    name: isMobile ? 'Navigation mobile' : 'Navigation principale',
  });
  const home = navigation.getByRole('link', { name: 'Accueil', exact: true });
  await home.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/accueil$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('LA FIERTÉ');
  await page.getByRole('link', { name: 'Gaindé Sportif — boutique', exact: true }).click();
  await expect(page).toHaveURL(/\/boutique$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('/collections?category=maillots');
  await expect(page).toHaveURL(/\/boutique\?category=maillots$/);
  await expect(
    page.getByRole('heading', { name: 'Aucun produit pour cette recherche.' }),
  ).toBeVisible();
  await expect(page.getByTestId('catalogue-card')).toHaveCount(0);
  await expect(page.locator('.product-card')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Rechercher', exact: true })).toHaveCount(1);
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  if (isMobile) {
    await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
    await page
      .getByRole('navigation', { name: 'Navigation mobile' })
      .getByRole('link', { name: 'Contact', exact: true })
      .click();
  } else await page.getByRole('link', { name: 'Parlons-en', exact: true }).click();
  await expect(page).toHaveURL(/contact/);
  expect(errors).toEqual([]);
});

test('Gaindé Infra est accessible depuis le menu et signale la section active', async ({
  page,
  isMobile,
}) => {
  await page.goto('/contact');
  const openMenu = page.getByRole('button', { name: 'Ouvrir le menu' });
  if (isMobile) await openMenu.click();
  const menu = page.getByRole('navigation', {
    name: isMobile ? 'Navigation mobile' : 'Navigation principale',
  });
  const infra = menu.getByRole('link', { name: 'Gaindé Infra', exact: true });
  await infra.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/infra\/inscription$/);
  await expect(page.getByRole('heading', { name: 'Créer mon espace de gestion' })).toBeVisible();
  if (isMobile) {
    await expect(page.getByRole('dialog', { name: 'Gaindé Sportif' })).toHaveCount(0);
    await openMenu.click();
  }
  await expect(infra).toHaveAttribute('aria-current', 'page');
});

test('recherche et états vides', async ({ page }) => {
  await page.route('**/api/catalogue?*', (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 24 } }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
  const search = page.getByRole('dialog', { name: 'Rechercher un produit', exact: true });
  await expect(
    search.getByText('Les premières pièces arrivent ici.', { exact: true }),
  ).toBeVisible();
  await search.getByRole('searchbox', { name: 'Rechercher un produit', exact: true }).fill('zzzz');
  await expect(search.getByText('Aucun résultat pour « zzzz ».', { exact: true })).toBeVisible();
  await search
    .getByRole('searchbox', { name: 'Rechercher un produit', exact: true })
    .press('Enter');
  await expect(page).toHaveURL(/\/boutique\?q=zzzz$/);
  await expect(
    page.getByRole('heading', { name: 'Aucun produit pour cette recherche.' }),
  ).toBeVisible();
  await page.goto('/collections?category=t-shirts-polos&q=zzzz');
  await expect(page).toHaveURL(/\/boutique\?category=t-shirts-polos&q=zzzz$/);
  await expect(page.getByRole('button', { name: 'Rechercher', exact: true })).toHaveCount(1);
  await expect(page.getByRole('searchbox')).toHaveCount(0);
});

test('formulaire : validation, succès simulé et échec honnête', async ({ page }) => {
  await page.goto('/contact?subject=personnalisation');
  await page.getByRole('button', { name: 'Envoyer mon message' }).click();
  await expect(page.getByText('Indiquez au moins 2 caractères.')).toBeVisible();
  await page.getByLabel('Votre nom', { exact: true }).fill('Test technique');
  await page.getByLabel('Votre téléphone', { exact: true }).fill('+221770000000');
  await page.getByLabel('Votre adresse email', { exact: true }).fill('test@example.com');
  await page
    .getByLabel('Votre message', { exact: true })
    .fill('Ceci est un test technique automatisé.');
  await page.locator('#consent').check();
  await page.route('**/api/contact', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Votre message n’a pas été enregistré.' }),
    }),
  );
  await page.getByRole('button', { name: 'Envoyer mon message' }).click();
  await expect(page.locator('.form-error-message')).toContainText('n’a pas été enregistré');
  await expect(page.locator('#message')).toHaveValue('Ceci est un test technique automatisé.');
  await page.route('**/api/contact', (route) =>
    route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ reference: '11111111-1111-4111-8111-111111111111' }),
    }),
  );
  await page.getByRole('button', { name: 'Envoyer mon message' }).click();
  await expect(page.getByRole('heading', { name: 'Le premier pas est fait.' })).toBeVisible();
  await expect(page.getByText('Aucun email de confirmation automatique')).toBeVisible();
});

test('accessibilité WCAG : accueil, contact, boutique et dialogue', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/catalogue?*', (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 24 } }),
  );
  for (const path of ['/accueil', '/contact', '/boutique', '/a-propos']) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      result.violations,
      `${path} : ${JSON.stringify(result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })))}`,
    ).toEqual([]);
  }
  await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('PWA : manifeste, repli sans connexion et aucune API mise en cache', async ({
  page,
  context,
}) => {
  await page.goto('/');
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe('/boutique');
  expect(manifest.icons).toHaveLength(3);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.goto('/contact');
  await expect(page.getByRole('heading', { name: 'Le réseau fait une pause.' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Retour à la boutique', exact: true }),
  ).toHaveAttribute('href', '/boutique');
  const urls = await page.evaluate(async () => {
    const names = await caches.keys();
    return (
      await Promise.all(
        names.map(async (name) => (await (await caches.open(name)).keys()).map((r) => r.url)),
      )
    ).flat();
  });
  expect(urls.some((u) => u.includes('/api/') || u.endsWith('/contact'))).toBe(false);
  await context.setOffline(false);
});

test('404 et affichage réduit sans débordement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/page-inexistante');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('On a perdu');
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `débordement à ${width}px`,
    ).toBe(true);
  }
});
