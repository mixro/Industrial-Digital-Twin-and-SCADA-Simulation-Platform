import { expect, test } from '@playwright/test';
import { go, mimicItem, openApp, setRole, setSpeed } from './helpers';

const PAGES = [
  ['Plant Overview', 'Plant Overview'],
  ['Digital Twin', 'Digital Twin · Plant Mimic'],
  ['3D Plant', '3D Plant'],
  ['Electrical Power', 'Electrical Power & Distribution'],
  ['Motors & Drives', 'Motor Control & Electric Drives'],
  ['Water & Fluid', 'Water, Pumping & Fluid Systems'],
  ['Manufacturing', 'Manufacturing & Material Handling'],
  ['Thermal Process', 'Thermal & Process Control'],
  ['Utilities', 'Utilities'],
  ['Instrumentation', 'Instrumentation & Automation'],
  ['Alarms & Events', 'Alarms & Events'],
  ['Trends & Analytics', 'Trends & Analytics'],
  ['Learn', 'Learn'],
  ['Simulation Lab', 'Simulation Laboratory'],
  ['Equipment Registry', 'Equipment Registry'],
  ['System Settings', 'System Settings'],
  ['Documentation', 'System Documentation'],
] as const;

test('every page renders without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await openApp(page);
  for (const [nav, heading] of PAGES) {
    await go(page, nav);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
  }
  expect(errors).toEqual([]);
});

test('a Viewer cannot operate equipment', async ({ page }) => {
  await openApp(page, '/twin');
  await setRole(page, 'Viewer');
  await mimicItem(page, 'M-101').click();
  const inspector = page.getByRole('complementary', { name: 'Equipment inspector' });
  await expect(inspector).toContainText('M-101');
  await expect(inspector.getByRole('button', { name: 'Stop', exact: true })).toBeDisabled();
  await expect(page.getByLabel('Simulation speed')).toBeDisabled();
});

test('demo: motor overload trips M-101, the alarm is raised and acknowledged', async ({ page }) => {
  await openApp(page, '/lab');
  await setRole(page, 'Simulation Engineer');
  await setSpeed(page, 20);
  await page.getByRole('button', { name: /Motor overload and trip/ }).click();
  await page.getByRole('button', { name: 'Start scenario' }).click();
  await go(page, 'Alarms & Events');
  const table = page.getByRole('main');
  await expect(table.getByText('M-101 overload trip').first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Acknowledge all' }).click();
  await expect(page.getByRole('button', { name: /0 unacknowledged/ })).toBeVisible();
  await go(page, 'Motors & Drives');
  await expect(page.getByRole('main').getByText('TRIPPED').first()).toBeVisible();
});

test('utility failure: the standby generator picks up the bus', async ({ page }) => {
  await openApp(page, '/lab');
  await setRole(page, 'Simulation Engineer');
  await setSpeed(page, 5);
  await page.getByRole('button', { name: /Plant power interruption/ }).click();
  await page.getByRole('button', { name: 'Start scenario' }).click();
  await go(page, 'Utilities');
  await expect(page.getByRole('main').getByText(/GENERATOR · AUTO/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('main').getByText('Plant on standby generator').first()).toBeVisible();
});

test('cooling failure heats TK-301 until TSHH-301 stops the agitator', async ({ page }) => {
  await openApp(page, '/lab');
  await setRole(page, 'Simulation Engineer');
  await setSpeed(page, 120);
  await page.getByRole('button', { name: /Cooling failure and temperature rise/ }).click();
  await page.getByRole('button', { name: 'Start scenario' }).click();
  await go(page, 'Thermal Process');
  await expect(page.getByRole('main').getByText('TK-301 high-high temperature').first()).toBeVisible({ timeout: 40_000 });
  await expect(page.getByRole('main').getByText(/HIGH-HIGH/).first()).toBeVisible();
});

test('registry: an Administrator adds equipment with ID validation and it survives a reload', async ({ page }) => {
  await openApp(page, '/equipment');
  await expect(page.getByRole('button', { name: 'Add equipment' })).toHaveCount(0);
  await setRole(page, 'Administrator');
  await page.getByRole('button', { name: 'Add equipment' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add equipment' });
  await dialog.getByLabel('Equipment ID').fill('P-201');
  await expect(dialog.getByText('P-201 already exists')).toBeVisible();
  await dialog.getByLabel('Equipment ID').fill('P-402');
  await dialog.getByLabel('Name', { exact: true }).fill('Standby cooling water pump');
  await dialog.getByLabel('Location').fill('Cooling plant');
  await dialog.getByLabel('Rating value').fill('3');
  await dialog.getByRole('button', { name: 'Add equipment' }).click();
  await expect(page.getByRole('cell', { name: /Standby cooling water pump/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('cell', { name: /Standby cooling water pump/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /P-402/ })).toContainText('not simulated');
});

test('registry: an operating limit change is applied to the running plant', async ({ page }) => {
  await openApp(page, '/equipment');
  await setRole(page, 'Administrator');
  await page.getByRole('row', { name: /^TK-301 Heated process vessel/ }).getByRole('button', { name: 'Edit' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit TK-301' });
  await dialog.getByLabel('TK-301 high temperature limit').fill('58');
  await dialog.getByRole('row', { name: /TK-301 high temperature/ }).getByRole('button', { name: 'Apply' }).click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await go(page, 'Alarms & Events');
  await expect(page.getByRole('main').getByText('TK-301 high temperature').first()).toBeVisible({ timeout: 20_000 });
});

test('trends: the 24 h range reads from the historian', async ({ page }) => {
  await openApp(page, '/trends');
  await setRole(page, 'Simulation Engineer');
  await setSpeed(page, 360);
  await page.getByRole('button', { name: 'Last 24 h' }).click();
  await page.getByRole('button', { name: 'Process temperature' }).click();
  await expect(page.getByText(/10 s averages from the browser historian/)).toBeVisible();
  await expect(page.getByText(/Data shown: 06:00:00 to/)).toBeVisible({ timeout: 30_000 });
});

test('utilities: cutting the utility from the Utilities page transfers ATS-01 to the generator', async ({ page }) => {
  await openApp(page, '/utilities');
  await setRole(page, 'Simulation Engineer');
  await setSpeed(page, 5);
  await page.getByRole('button', { name: 'Cut utility supply' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('main').getByText(/GENERATOR · AUTO/).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Restore utility supply' }).click();
  await expect(page.getByRole('main').getByText(/UTILITY · AUTO/).first()).toBeVisible({ timeout: 30_000 });
});

test('documentation links components to the live inspector and pages', async ({ page }) => {
  await openApp(page, '/docs');
  await expect(page.getByRole('heading', { name: 'Component reference' })).toBeVisible();
  await page.locator('#c-G-01').getByRole('button', { name: 'Inspect live values' }).click();
  await expect(page.getByRole('complementary', { name: 'Equipment inspector' })).toContainText('G-01');
  await page.locator('#c-TK-301').getByRole('button', { name: 'Show on Digital Twin' }).click();
  await expect(page).toHaveURL(/\/twin$/);
  await expect(page.getByRole('complementary', { name: 'Equipment inspector' })).toContainText('TK-301');
});

test('3D plant: every equipment item is in the model and opens the inspector', async ({ page }) => {
  await openApp(page, '/plant-3d');
  const goTo = page.getByLabel('Go to equipment');
  await expect(goTo).toBeEnabled({ timeout: 40_000 });
  await expect(page.getByRole('group', { name: '3D plant model' }).locator('canvas')).toBeVisible();
  // The 31 items of the plant definition plus the placeholder.
  await expect(goTo.locator('option')).toHaveCount(32);
  await goTo.selectOption('TK-301');
  await expect(page.getByRole('complementary', { name: 'Equipment inspector' })).toContainText('TK-301');
  await expect(page.getByRole('button', { name: /^TK-301 Heated process vessel/ })).toBeVisible();
  await page.getByRole('button', { name: 'Cooling tower', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cooling tower', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('side menu groups fold, keep the current page visible and are remembered', async ({ page }) => {
  await openApp(page, '/lab');
  const side = page.getByRole('navigation', { name: 'Departments' });
  const learn = side.getByRole('list', { name: 'Learn' });
  await expect(learn.getByRole('link')).toHaveText(['Learn', 'Simulation Lab']);
  await side.getByRole('button', { name: 'Learn' }).click();
  await expect(learn.getByRole('link')).toHaveText(['Simulation Lab']);
  await page.reload();
  await expect(side.getByRole('button', { name: 'Learn' })).toHaveAttribute('aria-expanded', 'false');
  await side.getByRole('button', { name: 'Learn' }).click();
  await expect(learn.getByRole('link')).toHaveCount(2);
});

test('learn: a lesson follows you to other pages, checks the task on the live plant and ends with a question', async ({ page }) => {
  await openApp(page, '/learn');
  await page.getByRole('button', { name: 'Start Drive the production line' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Drive the production line');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Open Motors & Drives' }).click();

  const guide = page.getByRole('complementary', { name: 'Lesson guide' });
  await expect(guide).toContainText('Slow the line down');
  await guide.getByRole('button', { name: 'Inspect M-101' }).click();
  const inspector = page.getByRole('complementary', { name: 'Equipment inspector' });
  await expect(guide.getByText('Your task:')).toBeVisible();
  await inspector.getByRole('spinbutton').fill('30');
  await inspector.getByRole('button', { name: 'Apply' }).click();
  await expect(guide.getByText('Task done:')).toBeVisible({ timeout: 20_000 });

  await page.reload();
  await expect(guide).toContainText('Slow the line down');
  await guide.getByRole('button', { name: 'Next' }).click();
  await guide.getByRole('button', { name: 'Next' }).click();
  await guide.getByRole('link', { name: 'Question' }).click();
  await page.getByLabel('800 rpm').check();
  await expect(page.getByText('Not quite')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Finish/ })).toBeDisabled();
  await page.getByLabel('1,200 rpm').check();
  await page.getByRole('button', { name: /^Finish/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Move and control water');
  await page.getByRole('link', { name: 'All lessons' }).click();
  await expect(page.getByText('1 of 14 lessons finished')).toBeVisible();
});

test.describe('mobile navigation', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('bottom bar scrolls through every page and More toggles the side menu', async ({ page }) => {
    await openApp(page);
    const bar = page.getByRole('navigation', { name: 'Quick navigation' });
    const side = page.getByRole('navigation', { name: 'Departments' });
    await expect(bar).toBeVisible();
    await expect(side).toBeHidden();
    await expect(bar.getByRole('link')).toHaveCount(PAGES.length);

    await bar.getByRole('link', { name: 'Documentation', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('System Documentation');
    const more = bar.getByRole('button', { name: 'More' });
    await expect(more).toBeInViewport();

    await more.click();
    await expect(side).toBeVisible();
    await side.getByRole('link', { name: 'Utilities', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Utilities');
    await expect(side).toBeHidden();
  });
});

test('top bar switches the theme and folds the side menu, and both are remembered', async ({ page }) => {
  await openApp(page);
  const html = page.locator('html');
  await page.getByRole('button', { name: /Switch to (light|dark) theme/ }).click();
  const light = await html.evaluate((el) => el.classList.contains('light'));
  await page.reload();
  await expect(html).toHaveClass(light ? /light/ : /^(?!.*light)/);

  const side = page.getByRole('navigation', { name: 'Departments' });
  await page.getByRole('button', { name: 'Hide side menu' }).click();
  await expect(side.getByText('Plant Overview', { exact: true })).toHaveClass(/sr-only/);
  await page.reload();
  await page.getByRole('button', { name: 'Show side menu' }).click();
  await expect(side.getByText('Plant Overview', { exact: true })).not.toHaveClass(/sr-only/);
});

test('the app can be installed: manifest, icons and service worker are served', async ({ page, request }) => {
  await openApp(page);
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(href!)).json();
  expect(manifest.display).toBe('standalone');
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  expect((await request.get('/apple-touch-icon.png')).ok()).toBe(true);
  expect((await request.get('/sw.js')).ok()).toBe(true);
});
