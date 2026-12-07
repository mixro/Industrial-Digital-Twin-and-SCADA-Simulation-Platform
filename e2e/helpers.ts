import { expect, type Page } from '@playwright/test';

/** Open the app, start from clean browser storage, and wait for the engine. */
export async function openApp(page: Page, path = '/') {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-init')) {
      localStorage.clear();
      sessionStorage.setItem('e2e-init', '1');
    }
  });
  await page.goto(path);
  await expect(page.getByText('Engine connected')).toBeVisible();
}

export async function setRole(page: Page, role: 'Viewer' | 'Operator' | 'Simulation Engineer' | 'Administrator') {
  await page.getByLabel('Role').selectOption(role);
}

export async function setSpeed(page: Page, speed: number) {
  await page.getByLabel('Simulation speed').selectOption(String(speed));
  await expect(page.getByLabel('Simulation clock')).toContainText(`${speed}x`);
}

export async function go(page: Page, label: string) {
  await page.getByRole('navigation', { name: 'Departments' }).getByRole('link', { name: label, exact: true }).click();
}

/** Mimic symbols are focusable SVG groups with role=button and the equipment ID as name. */
export const mimicItem = (page: Page, id: string) => page.getByRole('button', { name: new RegExp(`^${id}\\b`) }).first();
