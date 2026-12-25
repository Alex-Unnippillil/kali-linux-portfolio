import { expect, type Locator } from '@playwright/test';

export type Workflows = Record<string, (frame: Locator) => Promise<void>>;

export function controls(frame: Locator) {
  const body = frame.locator('.windowMainScreen');
  const button = (name: string) => body.getByRole('button', { name, exact: true }).first();
  const label = (name: string) => body.getByLabel(name, { exact: true }).first();
  const click = (name: string) => button(name).click();

  const txt = (value: string) => body.getByText(value, { exact: true });
  const waitText = (value: string) => expect(txt(value).first()).toBeVisible();
  const key = (value: string) => frame.page().keyboard.press(value);
  return { body, page: frame.page(), button, label, click, txt, waitText, key };
}
