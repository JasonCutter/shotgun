// Trusted deterministic test operator; never loads source-provided code or provider credentials.
import { parentPort, workerData } from 'node:worker_threads';
import { createHash } from 'node:crypto';
const { input, checkpoint } = workerData;
if (input.mode === 'spin') {
  for (;;) {
    /* Host must stay responsive and terminate this worker. */
  }
}
if (input.mode === 'malformed') parentPort.postMessage({ type: 'complete', extraAuthority: true });
else {
  let cursor = checkpoint?.cursor ?? 0;
  const digest = checkpoint?.digest ?? 'seed';
  let value = digest;
  while (cursor < input.total) {
    value = createHash('sha256').update(`${value}:${cursor}`).digest('hex');
    cursor++;
    parentPort.postMessage({ type: 'checkpoint', checkpoint: { cursor, digest: value } });
    await new Promise((r) => setTimeout(r, input.delayMs ?? 1));
  }
  parentPort.postMessage({
    type: 'complete',
    checkpoint: { cursor, digest: value },
    resultRef: `sha256:${value}`,
  });
}
