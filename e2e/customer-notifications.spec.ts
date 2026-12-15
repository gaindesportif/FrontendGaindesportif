import { test, expect, type Page } from './fixtures';
import AxeBuilder from '@axe-core/playwright';
const id = '33333333-3333-4333-8333-333333333333';
const shareToken = 'a'.repeat(43);
const back = 'https://res.cloudinary.com/gainde-test/image/upload/verso.webp';
async function setup(
  page: Page,
  mailConfigured = true,
  image?: string,
  flockingName?: string,
  role: 'admin' | 'owner' = 'admin',
) {
  let status = 'prepared',
    version = 0;
  let unavailable = false;
  let deleted = false;
  const updates: unknown[] = [];
  const deletions: string[] = [];
  const references: (string | null)[] = [];
  await page.route('**/api/customer/**', (route) =>
    route.fulfill({ status: 401, json: { message: 'Session requise.' } }),
  );
  await page.route('**/api/admin/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/flocking-share'))
      return route.fulfill({ status: 201, json: { token: shareToken } });
    if (url.pathname.endsWith('/auth/me'))
      return route.fulfill({
        json: {
          user: {
            id: '11111111-1111-4111-8111-111111111111',
            username: 'recette',
            displayName: 'Équipe recette',
            role,
            active: true,
            createdAt: '2026-10-21T00:00:00Z',
          },
        },
      });
    if (route.request().method() === 'DELETE') {
      deletions.push(url.pathname);
      if (unavailable)
        return route.fulfill({
          status: 503,
          json: { message: 'Service indisponible. Réessayez.' },
        });
      deleted = true;
      return route.fulfill({ status: 204 });
    }
    if (route.request().method() === 'PATCH') {
      const body = route.request().postDataJSON();
      updates.push(body);
      if (unavailable)
        return route.fulfill({
          status: 503,
          json: { message: 'Service indisponible. Réessayez.' },
        });
      status = body.status;
      version++;
      return route.fulfill({
        json: { ok: true, notification: mailConfigured ? 'queued' : 'unconfigured' },
      });
    }
    const reference = url.searchParams.get('reference');
    if (url.pathname.endsWith('/customer-requests')) references.push(reference);
    const found = !deleted && (!reference || reference === id);
    return route.fulfill({
      json: {
        items: found
          ? [
              {
                id,
                productName: 'Article synthétique de recette',
                image: image ?? null,
                ...(flockingName
                  ? {
                      orderDetails: {
                        fulfillment: 'pickup',
                        image: image ?? null,
                        backImage: back,
                        flocking: {
                          name: flockingName,
                          number: '07',
                          namePosition: { x: 50, y: 35 },
                          numberPosition: { x: 50, y: 56 },
                        },
                      },
                    }
                  : {}),
                quantity: 1,
                priceXof: 1000,
                size: null,
                color: null,
                createdAt: '2026-10-21T00:00:00Z',
                processingStatus: status,
                statusVersion: version,
                notificationStatus: version && mailConfigured ? 'queued' : 'none',
                account: {
                  displayName: 'Client recette',
                  email: 'client@example.test',
                  emailVerifiedAt: '2026-10-21T00:00:00Z',
                },
              },
            ]
          : [],
        total: found ? 1 : 0,
        page: 1,
        mailConfigured,
      },
    });
  });
  return {
    updates,
    deletions,
    references,
    fail: () => {
      unavailable = true;
    },
    recover: () => {
      unavailable = false;
    },
  };
}
test('demandes : statut confirmé explicitement, e-mail annoncé en attente et clavier accessible', async ({
  page,
}) => {
  const mock = await setup(page);
  await page.goto('/administration/demandes');
  await expect(page.getByRole('heading', { name: 'Commandes clients', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmer la commande', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(mock.updates).toHaveLength(0);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  expect(mock.updates).toHaveLength(0);
  await page.getByRole('button', { name: 'Confirmer la commande', exact: true }).click();
  expect(
    (
      await new AxeBuilder({ page })
        .include('main')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await dialog.getByRole('button', { name: 'Confirmer cette étape', exact: true }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('en attente');
  expect(mock.updates).toEqual([{ status: 'received', version: 0, confirmed: true }]);
  await expect(
    page.getByRole('button', { name: 'Confirmer la remise', exact: true }),
  ).toBeVisible();
});

test('demandes : un administrateur classique ne peut pas supprimer une commande', async ({
  page,
}) => {
  const mock = await setup(page);
  await page.goto('/administration/demandes');
  await expect(page.getByRole('heading', { name: 'Article synthétique de recette' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Supprimer la commande', exact: true }),
  ).toHaveCount(0);
  expect(mock.deletions).toEqual([]);
});

test('demandes : le propriétaire confirme la suppression et peut réessayer après une panne', async ({
  page,
}) => {
  const mock = await setup(page, true, undefined, undefined, 'owner');
  await page.goto(`/administration/demandes?reference=${id}`);
  const remove = page.getByRole('button', { name: 'Supprimer la commande', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Supprimer la commande' });
  await remove.press('Enter');
  await expect(dialog).toContainText('Cette action est définitive.');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  expect(mock.deletions).toEqual([]);

  await remove.click();
  const confirm = dialog.getByRole('button', { name: 'Supprimer définitivement' });
  mock.fail();
  await confirm.click();
  await expect(dialog.getByRole('alert')).toContainText('indisponible');
  await expect(dialog).toBeVisible();
  await expect(page.getByText('Commande supprimée.')).toHaveCount(0);

  mock.recover();
  await confirm.click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Commande supprimée.');
  await expect(page.getByText('Cette demande est introuvable.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Détail de la commande' })).toBeFocused();
  expect(mock.deletions).toEqual(Array(2).fill(`/api/admin/customer-requests/${id}`));
});

test('demandes : le fournisseur reçoit un lien de photo sans les données du client', async ({
  page,
  context,
}) => {
  const photo = 'https://res.cloudinary.com/gainde-test/image/upload/recto.webp';
  await context.route(photo, (route) =>
    route.fulfill({ path: 'public/images/senegal-vert.webp', contentType: 'image/webp' }),
  );
  await context.route(back, (route) =>
    route.fulfill({ path: 'public/images/senegal-vert.webp', contentType: 'image/webp' }),
  );
  await setup(page, true, photo, 'sidy Ndiaye');
  await page.goto('/administration/demandes');
  const card = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Article synthétique de recette' }),
  });
  await expect(card.getByRole('link', { name: 'Voir l’image de l’article' })).toHaveAttribute(
    'href',
    photo,
  );
  const orderedProduct = card.getByRole('region', { name: 'Article commandé' });
  await expect(orderedProduct.getByRole('img', { name: 'Verso du maillot' })).toHaveAttribute(
    'src',
    back,
  );
  await expect(orderedProduct.getByText('sidy Ndiaye', { exact: true })).toBeVisible();
  await expect(orderedProduct.getByText('07', { exact: true })).toBeVisible();
  await card.getByRole('button', { name: 'Partager avec le fournisseur' }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Partager avec le fournisseur' });
  const view = dialog.getByRole('link', { name: 'Voir l’image de l’article' });
  const opened = context.waitForEvent('page');
  await view.press('Enter');
  const photoPage = await opened;
  await expect(photoPage).toHaveURL(photo);
  await photoPage.close();
  const content = await dialog.getByLabel('Informations de préparation').inputValue();
  const personalizedLink = new URL('/fournisseur/flocage/' + shareToken, page.url()).href;
  await expect(dialog.getByRole('link', { name: 'Voir le verso personnalisé' })).toHaveAttribute(
    'href',
    personalizedLink,
  );
  expect(content).toContain(personalizedLink);
  expect(content).not.toContain(back);
  expect(content).toContain(`Voir l’image de l’article\n${photo}`);
  expect(content).toContain('Nom : sidy Ndiaye');
  expect(content).toContain('Numéro : 07');
  expect(content).not.toContain('client@example.test');
  expect(content).not.toContain(id);
  expect(content).not.toContain('CFA');
});

test('demandes : une ancienne photo invalide ne bloque pas la commande', async ({ page }) => {
  await setup(page, true, 'ancienne-photo.jpg');
  await page.goto('/administration/demandes');
  await expect(page.getByRole('heading', { name: 'Article synthétique de recette' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Voir l’image de l’article' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Partager avec le fournisseur' }).click();
  const dialog = page.getByRole('dialog', { name: 'Partager avec le fournisseur' });
  const content = await dialog.getByLabel('Informations de préparation').inputValue();
  expect(content).toContain('Article synthétique de recette');
  expect(content).not.toContain('ancienne-photo.jpg');
});
test('demandes : panne réseau conservée dans la confirmation sans annoncer un envoi', async ({
  page,
}) => {
  const mock = await setup(page);
  mock.fail();
  await page.goto('/administration/demandes');
  await page.getByRole('button', { name: 'Confirmer la commande', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Confirmer cette étape', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('indisponible');
  await expect(page.getByRole('main').getByRole('status')).toHaveCount(0);
  await expect(dialog).toBeVisible();
});

test('demandes : suivi confirmé sans e-mail et sans demande de vérification client', async ({
  page,
}) => {
  const mock = await setup(page, false);
  await page.goto('/administration/demandes');
  await page.getByRole('button', { name: 'Confirmer la commande', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Aucun e-mail ne sera envoyé');
  await dialog.getByRole('button', { name: 'Confirmer cette étape', exact: true }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('Aucun e-mail envoyé');
  expect(mock.updates).toEqual([{ status: 'received', version: 0, confirmed: true }]);
  await expect(
    page.getByRole('button', { name: 'Confirmer la remise', exact: true }),
  ).toBeVisible();
});

test('demandes : le lien e-mail retrouve la commande après connexion', async ({ page }) => {
  const mock = await setup(page);
  let signedIn = false;
  await page.route('**/api/admin/auth/**', (route) => {
    if (route.request().url().endsWith('/auth/login')) {
      signedIn = true;
      return route.fulfill({ json: { ok: true } });
    }
    return signedIn
      ? route.fallback()
      : route.fulfill({ status: 401, json: { message: 'Session requise.' } });
  });

  await page.goto(`/administration/demandes?reference=${id}`);
  await expect(page.getByText('Article synthétique de recette')).toHaveCount(0);
  expect(mock.references).toEqual([]);
  await page.getByRole('link', { name: 'Se connecter', exact: true }).click();
  await expect(page).toHaveURL(`/administration/connexion?reference=${id}`);
  await page.getByLabel('Identifiant du compte').fill('recette');
  await page.getByLabel('Mot de passe', { exact: true }).fill('motdepasse-recette');
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page).toHaveURL(`/administration/demandes?reference=${id}`);
  await expect(page.getByRole('heading', { name: 'Article synthétique de recette' })).toBeVisible();
  expect(mock.references).toContain(id);

  await page.getByRole('link', { name: 'Toutes les commandes' }).click();
  await expect(page).toHaveURL('/administration/demandes');
  await expect(page.getByRole('heading', { name: 'Article synthétique de recette' })).toBeVisible();
  expect(mock.references).toContain(null);

  await page.goto('/administration/demandes?reference=33333333-3333-4333-8333-333333333334');
  await expect(page.getByText('Cette demande est introuvable.')).toBeVisible();
});
