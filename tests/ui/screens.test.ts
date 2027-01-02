import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Kilo } from './kilo';

/** Every page: fits on the smallest phone, usable with letters twice as big, readable, easy to hit. */

const pages: Record<string, (kilo: Kilo) => Promise<unknown>> = {
  Heute: async () => undefined,
  'Heute, Übung offen': (k) => k.button(/^Beinpresse, /).click(),
  'Heute, frei': (k) => k.later(1),
  'Heute, geschafft': async (k) => {
    await k.start();
    for (let i = 0; i < 9; i += 1) await k.tick();
    await k.finish();
    await k.button('Fertig').click();
    await expect(k.page.getByRole('list', { name: 'Geschafft' })).toBeVisible();
  },
  'Heute, Anpassen': (k) => k.button('Anpassen').click(),
  Plan: (k) => k.button(/^Plan$/).click(),
  'Neuer Plan': async (k) => {
    await k.button(/^Plan$/).click();
    await k.button('Plan wechseln').click();
    await k.button('Neuen Plan erstellen').click();
    await k.button('Plan ansehen').click();
    await expect(k.button('Plan nutzen')).toBeVisible();
  },
  'Neuer Plan, Fragen': async (k) => {
    await k.button(/^Plan$/).click();
    await k.button('Plan wechseln').click();
    await k.button('Neuen Plan erstellen').click();
    await expect(k.button('Hanteln')).toBeVisible();
  },
  'Eigene Übung': async (k) => {
    await k.button(/^Plan$/).click();
    await k.button('Alle Übungen').click();
    await k.button('Eigene Übung anlegen').click();
    await k.page.getByLabel('Name', { exact: true }).fill('Rudern KH');
    await expect(k.page.getByRole('button', { name: 'Kurzhantel', exact: true })).toHaveAttribute('aria-pressed', 'true');
  },
  'Früheres Training': async (k) => {
    await k.button('Einstellungen').click();
    await k.button(/^Studio /).click();
    await k.button('Neues Studio').click();
    await k.page.getByLabel('Name des Studios').fill('Fitnessstudio am anderen Ende der Stadt');
    await k.button('Speichern').click();
    await k.button('Zurück').click();
    await k.button('Zurück').click();
    await k.button('Fortschritt').click();
    await k.button(/^Trainings: /).click();
    await k.button(/^Letzte Woche/).click();
    await k.page.getByRole('region', { name: 'Wochen' }).locator('li li button').first().click();
    await expect(k.page.getByRole('dialog').getByRole('combobox', { name: 'Studio' })).toBeVisible();
  },
  Fortschritt: (k) => k.button('Fortschritt').click(),
  'Fortschritt, Übung': async (k) => {
    await k.button('Fortschritt').click();
    await k.button(/^Beinpresse, /).click();
  },
  'Fortschritt, Muskeln': async (k) => {
    await k.button('Fortschritt').click();
    await k.button(/^Muskeln: /).click();
  },
  'Fortschritt, Trainings': async (k) => {
    await k.button('Fortschritt').click();
    await k.button(/^Trainings: /).click();
  },
  Einstellungen: (k) => k.button('Einstellungen').click(),
  'Einstellungen, Pausen': async (k) => {
    await k.button('Einstellungen').click();
    await k.button(/^Pausen und Töne/).click();
  },
  'Einstellungen, Sportart': async (k) => {
    await k.button('Einstellungen').click();
    await k.button(/^Zweite Sportart/).click();
    await k.page.getByRole('switch').click();
  },
  'Einstellungen, Sicherung': async (k) => {
    await k.button('Einstellungen').click();
    await k.button(/^Sicherung/).click();
  },
  Studios: async (k) => {
    await k.button('Einstellungen').click();
    await k.button(/^Studio /).click();
  },
  'Plan, Tag offen': async (k) => {
    await k.button(/^Plan$/).click();
    await k.button(/^Mo Ganzkörper A/).click();
  },
  'Plan, Tag ändern': async (k) => {
    await k.button(/^Plan$/).click();
    await k.button(/^Mo Ganzkörper A/).click();
    await k.button('Tag ändern: Ganzkörper A').click();
  },
  'Plan, Übung': async (k) => {
    await k.button(/^Plan$/).click();
    await k.button(/^Mo Ganzkörper A/).click();
    await k.page.getByRole('region', { name: 'Ganzkörper A' }).getByRole('button', { name: /^Beinpresse, / }).click();
    await k.sheet.getByRole('button', { name: 'Mehr' }).click();
  },
  'Plan, Muskeln': async (k) => {
    await k.button(/^Plan$/).click();
    await k.button('Sätze pro Muskel').click();
  },
  Training: (k) => k.start(),
  'Training, Pause': async (k) => {
    await k.start();
    for (let i = 0; i < 4; i++) await k.tick();
    await expect(k.rest).toBeVisible();
  },
  'Training, Übungen': async (k) => {
    await k.start();
    const [first] = await k.names();
    await (await k.list(first)).getByRole('button', { name: 'Mehr', exact: true }).click();
  },
  'Training, Gewicht': async (k) => {
    await k.start();
    await k.edit((await k.names())[0], 'Satz 1');
  },
  'Training, Satz, Mehr': async (k) => {
    await k.start();
    await k.edit((await k.names())[0], 'Satz 2');
    await k.button('Mehr zu diesem Satz').click();
  },
  'Training, Reihenfolge': async (k) => {
    await k.start();
    await (await k.list()).getByRole('button', { name: 'Reihenfolge ändern' }).click();
  },
  'Training, Tasten': async (k) => {
    await k.start();
    await k.edit((await k.names())[0], 'Satz 1');
    await k.type('Gewicht', '1300');
    await expect(k.button('Ja, 1300 kg')).toBeVisible();
  },
  'Training, Andere Zahl': async (k) => {
    await k.start();
    await k.button('Andere Zahl').click();
  },
  'Training, Ersetzen': async (k) => {
    await k.start();
    await k.menu((await k.names())[0], 'Ersetzen');
  },
  'Training, Notiz': async (k) => {
    await k.start();
    await k.menu((await k.names())[0], 'Notiz schreiben');
  },
  'Training, Gewichtsstufen': async (k) => {
    await k.start();
    await k.menu((await k.names())[0], 'Gewichtsstufen ändern');
  },
  'Training, Überblick': async (k) => {
    await k.start();
    for (let i = 0; i < 4; i++) await k.tick();
    await (await k.list()).getByRole('button', { name: 'Training abschließen' }).click();
    await expect(k.page.getByRole('region', { name: 'Überblick' })).toBeVisible();
  },
  Abschluss: async (k) => {
    await k.start();
    for (let i = 0; i < 4; i++) await k.tick();
    await k.finish();
    await expect(k.page.getByText('Geschafft')).toBeVisible();
  },
};

/** On a new phone, before there is a plan */
const firstPages: typeof pages = {
  Start: async () => undefined,
  'Start, Vorschlag': async (k) => {
    await k.button('Plan vorschlagen').click();
    await expect(k.button('Plan nutzen')).toBeVisible();
  },
  'Eigener Plan': async (k) => {
    await k.button('Eigenen Plan eintragen').click();
    await expect(k.button('Tag hinzufügen')).toBeVisible();
  },
  'Eigener Plan, Heute': async (k) => {
    await k.button('Eigenen Plan eintragen').click();
    await k.button(/^Heute$/).click();
    await expect(k.button('Übungen eintragen')).toBeVisible();
  },
};

const sizes = [
  { name: '320 breit', width: 320, height: 568, font: 100 },
  { name: 'Schrift 200 %', width: 360, height: 640, font: 200 },
];

for (const [name, go] of Object.entries({ ...pages, ...firstPages })) {
  test(`${name}: fits, reads and hits`, async ({ kilo, browserName }) => {
    const { page } = kilo;
    await (name in firstPages ? kilo.firstPage() : kilo.open());
    await go(kilo);
    await page.waitForTimeout(400);
    // The ticks at the end of a workout have landed. The clock of the rest runs for minutes and is not meant
    await page.waitForFunction(() => [...document.querySelectorAll('.tick-in, .animate-land')].every((el) => el.getAnimations().every((a) => a.playState === 'finished')));
    for (const s of sizes) {
      await page.setViewportSize(s);
      await page.evaluate((f) => (document.documentElement.style.fontSize = `${f}%`), s.font);
      await kilo.fits();
      // 44 px high. Seven days next to each other are narrower on a small phone
      const small = await page.evaluate(() => {
        const layer = document.querySelector('[role=dialog]') ?? document;
        return [...layer.querySelectorAll<HTMLElement>(
          // A file is chosen by its label, the field itself is hidden
          'button, select, a[href], label:has([type=file]), input:not([type=checkbox], [type=file])'
        )]
          .filter((el) => el.offsetParent !== null)
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && (r.height < 43.5 || r.width < 32 || r.right > innerWidth + 1 || r.left < -1))
          .map(({ el, r }) => `${el.ariaLabel ?? el.innerText.slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.left)}`);
      });
      expect(small, s.name).toEqual([]);
      // A surface with round corners cuts off what is wider than itself, and the page is none the wider for it
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.rows, .tile')]
          .filter((el) => el.offsetParent !== null && el.scrollWidth > el.clientWidth + 1)
          .map((el) => `${el.innerText.slice(0, 40)} ${el.scrollWidth} in ${el.clientWidth}`)
      );
      expect(cut, `${s.name}, cut off`).toEqual([]);
    }
    await page.setViewportSize({ width: 360, height: 640 });
    await page.evaluate(() => (document.documentElement.style.fontSize = ''));
    // To look at the pages: SHOTS=folder npm run test:ui -- screens --project=chromium
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
    // The rules are the same in every browser, one is enough
    if (browserName === 'chromium') {
      // Right after a tap the main button is held and pale on purpose: read what stays there
      await expect(page.locator('.is-held')).toHaveCount(0);
      await page.evaluate(() => Promise.allSettled(document.getAnimations().flatMap((x) => (x instanceof CSSTransition ? [x.finished] : []))));
      const { violations } = await new AxeBuilder({ page: page as never })
        // Reads „Do“ and „OK B“ below each other as „DoOK B“ and misses that in the name
        .disableRules('label-content-name-mismatch')
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
    }
  });
}

test('an ordinary day needs no scrolling, and the week stays where it is on every day', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  const week = page.getByRole('group', { name: 'Wochenplan Montag bis Sonntag' });
  for (const [width, height] of [[360, 640], [390, 844], [412, 915]]) {
    await page.setViewportSize({ width, height });
    const places = new Set<number>();
    for (const day of ['Mo', 'Di', 'Mi']) {
      await week.getByRole('button', { name: new RegExp(`^${day},`) }).click();
      places.add(Math.round((await week.boundingBox())!.y));
      expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), `${day} ${width} × ${height}`).toBeLessThanOrEqual(0);
    }
    expect([...places]).toHaveLength(1);
  }
});

test('the start button stays where it is, whatever hint there is', async ({ kilo }) => {
  await kilo.open();
  const place = async () => (await kilo.button('Training starten').boundingBox())!.y;
  const usual = await place();
  await kilo.later(42);
  await expect(kilo.page.getByText(/Letztes Training vor/)).toBeVisible();
  expect(Math.abs((await place()) - usual)).toBeLessThanOrEqual(2);
});

test('back closes the window first, and nothing is left behind', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const [first] = await kilo.names();
  await kilo.menu(first, 'Gewichtsstufen ändern');
  // One step at a time: first the sheet on top, then the list below it, then the workout stays
  await expect(kilo.page.getByRole('dialog')).toHaveCount(2);
  await kilo.page.goBack();
  await expect(kilo.page.getByRole('dialog')).toHaveCount(1);
  await expect(kilo.sheet).toHaveAccessibleName('Übungen');
  await kilo.page.goBack();
  await expect(kilo.page.getByRole('dialog')).toHaveCount(0);
  await expect(kilo.bar).toBeVisible();
});

test.describe('without a network', () => {
  test.use({ serviceWorkers: 'allow' });
  test('the app opens and a set is stored', async ({ kilo, context, browserName }) => {
    test.skip(browserName === 'firefox', 'Playwright cannot switch off the network for a service worker in Firefox');
    const { page } = kilo;
    await page.goto('./');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForTimeout(1500); // everything is stored for later
    await context.setOffline(true);
    await kilo.reload();
    await kilo.button('Plan vorschlagen').click();
    await kilo.button('Plan nutzen').click();
    const start = kilo.button(/^(Training starten|Heute schon machen)$/);
    await start.click();
    await kilo.big.click();
    await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  });
});
