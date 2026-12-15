import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import { expect, test } from '@playwright/test';

const host = '127.0.0.1';
const token = 't'.repeat(43);
const route = `/fournisseur/flocage/${token}`;
const verso = 'https://res.cloudinary.com/gainde-recette/image/upload/verso.svg';
const preview = {
  productName: 'Maillot de recette',
  backImage: verso,
  previewColor: 'Blanc',
  flocking: {
    name: 'Nom de recette',
    number: '07',
    inkColor: 'rouge',
    namePosition: { x: 43, y: 30 },
    numberPosition: { x: 58, y: 64 },
  },
};

async function listen(server: Server) {
  await once(server.listen(0, host), 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Port de test indisponible.');
  return address.port;
}

test.use({ javaScriptEnabled: false, serviceWorkers: 'block' });

test('visuel partagé : nom et numéro dessinés sur le verso dès le chargement', async ({ page }) => {
  // Le visuel est récupéré côté serveur, en dehors des interceptions du navigateur.
  const backend = createServer((request, response) => {
    if (request.url === `/api/v1/supplier-flocking/${token}`) {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(preview));
      return;
    }
    response.writeHead(404).end();
  });
  const backendPort = await listen(backend);

  const reservation = createServer();
  const frontendPort = await listen(reservation);
  await once(reservation.close(), 'close');
  const site = spawn(process.execPath, ['.next/standalone/server.js'], {
    env: {
      ...process.env,
      HOSTNAME: host,
      PORT: String(frontendPort),
      BACKEND_URL: `http://${host}:${backendPort}`,
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const url = `http://${host}:${frontendPort}${route}`;
  try {
    await expect
      .poll(
        async () => {
          const response = await fetch(url, { signal: AbortSignal.timeout(1200) }).catch(
            () => null,
          );
          await response?.text();
          return response?.status;
        },
        { timeout: 12_000 },
      )
      .toBe(200);
    await page.route(verso, (request) =>
      request.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="650"><rect width="420" height="650" fill="#fafafa"/></svg>',
      }),
    );
    const response = await page.goto(url);
    expect(response?.status()).toBe(200);

    const photo = page.getByRole('img', { name: 'Verso du maillot' });
    await expect(photo).toBeVisible();
    const image = (await photo.boundingBox())!;
    expect(image.width / image.height).toBeCloseTo(420 / 650);
    const { flocking } = preview;
    for (const [label, position] of [
      [flocking.name, flocking.namePosition],
      [flocking.number, flocking.numberPosition],
    ] as const) {
      const print = page.getByText(label, { exact: true });
      // Le texte de légende ne suffit pas. Le centre du flocage doit suivre la photo.
      await expect(print).toBeVisible();
      await expect(print).toHaveCSS('color', 'rgb(197, 31, 48)');
      const layer = (await print.boundingBox())!;
      expect(
        Math.abs(layer.x + layer.width / 2 - (image.x + (image.width * position.x) / 100)),
      ).toBeLessThan(1);
      expect(
        Math.abs(layer.y + layer.height / 2 - (image.y + (image.height * position.y) / 100)),
      ).toBeLessThan(1);
    }
  } finally {
    if (site.exitCode === null && site.signalCode === null) {
      const done = once(site, 'exit');
      site.kill();
      await done;
    }
    await once(backend.close(), 'close');
  }
});
