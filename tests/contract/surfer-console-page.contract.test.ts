import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, type Browser, type Page } from '@playwright/test';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { startSurferOperatorConsole } from '../../scripts/surfer-account-console.js';
import { consoleReviewFixture } from '../helpers/surfer-console-fixture.js';
let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ headless: true, args: ['--disable-gpu'] });
});
afterAll(async () => {
  await browser?.close();
});
async function fixture(apply = async () => ({ current: true, replayed: false }), evil = false) {
  let calls = 0;
  const review = consoleReviewFixture();
  if (evil)
    Object.assign(review.proposal, { projectId: '<img src=x onerror="window.injected=true">' });
  const server = await startSurferOperatorConsole({
      review,
      apply: async () => {
        calls++;
        return apply();
      },
    }),
    page = await browser.newPage();
  await page.goto(server.url);
  return {
    page,
    server,
    calls: () => calls,
    close: async () => {
      await page.close();
      await server.close();
    },
  };
}
async function review(page: Page) {
  await page.getByRole('button', { name: '변경 내용 확인', exact: true }).click();
  await page.locator('#details').waitFor({ state: 'visible' });
}
async function apply(page: Page) {
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '검토한 변경 적용', exact: true }).click();
}
describe('Actual local operator page browser behavior', () => {
  it('loads no review automatically, removes the bearer fragment and renders untrusted text without executing it', async () => {
    const f = await fixture(undefined, true);
    try {
      expect(f.page.url()).not.toContain('#');
      expect(await f.page.locator('#details').isHidden()).toBe(true);
      expect(f.calls()).toBe(0);
      await review(f.page);
      expect(await f.page.locator('#fields').textContent()).toContain('<img src=x');
      expect(await f.page.locator('#fields img').count()).toBe(0);
      expect(
        await f.page.evaluate(() => ({
          local: localStorage.length,
          session: sessionStorage.length,
        })),
      ).toEqual({ local: 0, session: 0 });
      expect(f.calls()).toBe(0);
    } finally {
      await f.close();
    }
  });
  it('requires explicit review and confirmation, then applies once and keeps result checks read-only', async () => {
    const f = await fixture();
    try {
      await review(f.page);
      expect(await f.page.locator('#apply').isDisabled()).toBe(true);
      await apply(f.page);
      await f.page
        .getByText('명령 처리 결과를 확인했습니다. 처리 시점 기준입니다.', { exact: true })
        .waitFor();
      await f.page.getByRole('button', { name: '적용 결과 다시 확인' }).click();
      await f.page
        .getByText('명령 처리 결과를 확인했습니다. 처리 시점 기준입니다.', { exact: true })
        .waitFor();
      expect(f.calls()).toBe(1);
      expect(await f.page.locator('#apply').isHidden()).toBe(true);
    } finally {
      await f.close();
    }
  });
  it('never re-enables apply after a failed transport even when the server is still at REVIEW', async () => {
    const f = await fixture();
    try {
      await review(f.page);
      await f.page.route('**/api/apply', (r) => r.abort());
      await apply(f.page);
      await f.page.getByText(/응답을 확인하지 못했습니다/).waitFor();
      await f.page.getByRole('button', { name: '적용 결과 다시 확인' }).click();
      await f.page.getByText(/이 화면에서 이미 적용을 시도했습니다/).waitFor();
      expect(await f.page.locator('#apply').isHidden()).toBe(true);
      expect(f.calls()).toBe(0);
    } finally {
      await f.close();
    }
  });
  it('recovers a lost browser acknowledgement by inspecting the same completed operation with no extra apply', async () => {
    const f = await fixture();
    try {
      await review(f.page);
      await f.page.route('**/api/apply', async (r) => {
        await r.fetch();
        await r.abort();
      });
      await apply(f.page);
      await f.page.getByText(/응답을 확인하지 못했습니다/).waitFor();
      await f.page.getByRole('button', { name: '적용 결과 다시 확인' }).click();
      await f.page
        .getByText('명령 처리 결과를 확인했습니다. 처리 시점 기준입니다.', { exact: true })
        .waitFor();
      expect(f.calls()).toBe(1);
    } finally {
      await f.close();
    }
  });
  it('shows an unknown result without raw errors or a retry button after an apply failure', async () => {
    const f = await fixture(async () => {
      throw Error('private-postgres-secret');
    });
    try {
      await review(f.page);
      await apply(f.page);
      await f.page.getByText(/적용 결과가 확정되지 않았습니다/).waitFor();
      expect(await f.page.locator('body').textContent()).not.toContain('private-postgres-secret');
      expect(await f.page.locator('#apply').isHidden()).toBe(true);
      expect(f.calls()).toBe(1);
    } finally {
      await f.close();
    }
  });
  it('explains a historical replay without claiming that the account is currently active', async () => {
    const f = await fixture(async () => ({ current: false, replayed: true }));
    try {
      await review(f.page);
      await apply(f.page);
      await f.page.getByText(/과거 명령의 영수증을 확인했습니다/).waitFor();
      expect(await f.page.locator('#status').textContent()).toContain(
        '현재 활성 상태를 의미하지 않습니다.',
      );
    } finally {
      await f.close();
    }
  });
  it('keeps desktop and mobile layouts within the viewport with no page error or external request', async () => {
    const f = await fixture(),
      errors: string[] = [],
      external: string[] = [];
    f.page.on('pageerror', (e) => errors.push(String(e)));
    f.page.on('request', (r) => {
      if (new URL(r.url()).origin !== new URL(f.page.url()).origin) external.push(r.url());
    });
    const root = '.data/surfer-console-page';
    await mkdir(root, { recursive: true });
    try {
      await review(f.page);
      for (const width of [1280, 390]) {
        await f.page.setViewportSize({ width, height: 1000 });
        expect(
          await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        ).toBe(true);
        await f.page.screenshot({ path: root + '/' + width + '.png', fullPage: true });
      }
      expect(errors).toEqual([]);
      expect(external).toEqual([]);
      await writeFile(
        root + '/qa.json',
        JSON.stringify({
          actualPage: true,
          authoredApplyPort: true,
          wholeApp: false,
          widths: [1280, 390],
          noHorizontalOverflow: true,
          pageErrors: errors,
          externalRequests: external,
          automaticWrites: 0,
        }),
      );
    } finally {
      await f.close();
    }
  });
});
