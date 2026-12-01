import { execFile } from 'node:child_process';
import { appendFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';

const run = promisify(execFile);
const mib = 1024 * 1024;
const p95 = (values: number[]) =>
  values.length ? [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1]! : null;

async function workingSets(container: string) {
  const [host, postgres] = await Promise.all([
    run(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `
      $tree = @(${process.pid})
      $all = @(Get-CimInstance Win32_Process)
      do {
        $size = $tree.Count
        $tree += @($all | Where-Object { $_.ParentProcessId -in $tree -and $_.ProcessId -notin $tree } | ForEach-Object ProcessId)
      } while ($tree.Count -gt $size)
      $chrome = @($all | Where-Object { $_.ProcessId -in $tree -and $_.Name -match '^chrome' } | ForEach-Object ProcessId)
      $browserBytes = (Get-Process -ErrorAction SilentlyContinue -Id $chrome | Measure-Object WorkingSet64 -Sum).Sum
      $vmBytes = (Get-Process 'VmmemWSL','Vmmem' -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum
      @{browserBytes=[long]$browserBytes; vmBytes=[long]$vmBytes} | ConvertTo-Json -Compress
    `,
      ],
      { timeout: 12_000, windowsHide: true },
    ),
    run('docker.exe', ['stats', '--no-stream', '--format', '{{.MemUsage}}', container], {
      timeout: 12_000,
      windowsHide: true,
    }),
  ]);
  const { browserBytes, vmBytes } = JSON.parse(host.stdout) as {
    browserBytes: number;
    vmBytes: number;
  };
  const amount = /^([\d.]+)(B|KiB|MiB|GiB)/u.exec(postgres.stdout.trim());
  if (!browserBytes || !amount) throw Error('Missing browser or PostgreSQL working set.');
  const unit = { B: 1, KiB: 1024, MiB: mib, GiB: mib * 1024 };
  const dbBytes = Number(amount[1]) * unit[amount[2] as keyof typeof unit];
  const nodeBytes = process.memoryUsage.rss();
  return {
    nodeMiB: nodeBytes / mib,
    browserMiB: browserBytes / mib,
    postgresMiB: dbBytes / mib,
    vmMiB: vmBytes / mib,
    productMiB: (nodeBytes + browserBytes + dbBytes) / mib,
  };
}

/** Measures a real Windows/Chromium/PG product path with a local answer fixture. */
export async function runSurferNotebookSoak(input: {
  base: string;
  sessionToken: string;
  container: string;
  output: string;
  seconds: number;
  idleSeconds: number;
  ask: (score: number) => Promise<unknown>;
  intake: (sequence: number) => Promise<unknown>;
}) {
  if (
    process.platform !== 'win32' ||
    !['shotgun-surfer-next-five-soak', 'shotgun-surfer-u3-energy-notebook-20261201'].includes(input.container)
  )
    throw Error('The Windows notebook soak requires its disposable PostgreSQL container.');
  if (
    !Number.isSafeInteger(input.seconds) ||
    input.seconds < 120 ||
    input.seconds > 7200 ||
    !Number.isSafeInteger(input.idleSeconds) ||
    input.idleSeconds < 15 ||
    input.idleSeconds > 600
  )
    throw Error('Invalid measured soak length.');
  const path = input.output;
  await writeFile(path, '', { flag: 'wx' });
  const record = async (event: unknown) => appendFile(path, JSON.stringify(event) + '\n');
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    await context.addCookies([
      { name: 'shotgun_session', value: input.sessionToken, url: input.base },
    ]);
    const page = await context.newPage();
    let browserErrors = 0;
    page.on('pageerror', () => browserErrors++);
    await page.goto(input.base + '/ask');
    await page.getByRole('textbox').first().waitFor({ timeout: 15_000 });
    const idleStarted = Date.now();
    await record({
      type: 'idle-start',
      at: new Date().toISOString(),
      requestedSeconds: input.idleSeconds,
    });
    const idleSamples = [];
    do {
      const resources = await workingSets(input.container);
      idleSamples.push(resources.productMiB);
      await record({ type: 'idle', at: new Date().toISOString(), ...resources });
      await delay(
        Math.min(30_000, Math.max(0, idleStarted + input.idleSeconds * 1000 - Date.now())),
      );
    } while (Date.now() < idleStarted + input.idleSeconds * 1000);

    const asks: number[] = [],
      ui: number[] = [],
      product = [];
    const start = Date.now();
    await record({
      type: 'load-start',
      at: new Date().toISOString(),
      requestedSeconds: input.seconds,
    });
    let cycles = 0,
      intakeCount = 0;
    do {
      const sequence = ++cycles;
      const lag = page.evaluate(
        () =>
          new Promise<number[]>((resolve) => {
            const samples: number[] = [];
            let last = performance.now();
            const timer = setInterval(() => {
              const now = performance.now();
              samples.push(Math.max(0, now - last - 16));
              last = now;
              if (samples.length === 150) {
                clearInterval(timer);
                resolve(samples);
              }
            }, 16);
          }),
      );
      const measure = async (score: number) => {
        const questionStart = performance.now();
        await input.ask(score);
        return performance.now() - questionStart;
      };
      const currentIntake =
        sequence === 1 || sequence % 5 === 0 ? input.intake(++intakeCount) : Promise.resolve();
      const [latency, lagMs] = await Promise.all([
        Promise.all([11, 28, 11, 28].map(measure)),
        lag,
        currentIntake,
      ]);
      const resources = await workingSets(input.container);
      asks.push(...latency);
      ui.push(...lagMs);
      product.push(resources.productMiB);
      await record({
        type: 'cycle',
        sequence,
        at: new Date().toISOString(),
        elapsedSeconds: (Date.now() - start) / 1000,
        intakeCount,
        askMs: latency,
        uiP95Ms: p95(lagMs),
        browserErrors,
        ...resources,
      });
      await delay(Math.min(50_000, Math.max(0, start + input.seconds * 1000 - Date.now())));
    } while (Date.now() < start + input.seconds * 1000);
    await record({
      type: 'complete',
      seconds: (Date.now() - start) / 1000,
      cycles,
      asks: asks.length,
      intakeCount,
      browserErrors,
      askP95Ms: p95(asks),
      uiP95Ms: p95(ui),
      idlePeakMiB: Math.max(...idleSamples),
      activePeakMiB: Math.max(...product),
    });
  } catch (error) {
    await record({ type: 'failed', at: new Date().toISOString() });
    throw error;
  } finally {
    await browser.close();
  }
}
