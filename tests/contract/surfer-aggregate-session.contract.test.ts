import { describe, it, expect } from 'vitest';
import { transactionAggregateSession } from '../../packages/postgres-transaction/src/aggregate-session.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
function fixture() {
  let active = true,
    loads = 0,
    writes = 0,
    revision = 0;
  let value = { sequence: 0, items: [] as string[] };
  const db = () => ({ value: structuredClone(value), revision, digest: surferDigest(value) });
  const transaction = transactionAggregateSession<typeof value>({
    active: () => {
      if (!active) throw Error('expired');
    },
    load: async () => {
      loads++;
      return db();
    },
    digest: surferDigest,
    validate: (old, next, digest, priorDigest) => {
      if (
        next.sequence < old.sequence ||
        next.sequence > old.sequence + 1 ||
        (next.sequence === old.sequence && digest !== priorDigest)
      )
        throw Error('invalid transition');
    },
    persist: async (expected, next) => {
      if (expected !== revision) throw Error('CAS');
      writes++;
      value = structuredClone(next);
      revision = next.sequence;
      return revision;
    },
  });
  return {
    transaction,
    db,
    expire: () => {
      active = false;
    },
    counts: () => ({ loads, writes }),
    external: () => {
      value = { sequence: revision + 1, items: ['external'] };
      revision++;
    },
  };
}
describe('Private aggregate snapshot bound to one row-locked transaction', () => {
  it('shares an immutable read view while returning detached results', async () => {
    const f = fixture();
    let view: ReturnType<typeof f.db>['value'] | undefined;
    const result = await f.transaction.read((s) => {
      view = s;
      return s;
    });
    result.items.push('result');
    expect(Object.isFrozen(view)).toBe(true);
    expect(Object.isFrozen(view!.items)).toBe(true);
    expect(() => view!.items.push('escape')).toThrow();
    expect(await f.transaction.read((s) => s.items)).toEqual([]);
    expect(f.counts()).toEqual({ loads: 1, writes: 0 });
  });
  it('rejects read mutation and reloads without persisting it', async () => {
    const f = fixture();
    await expect(
      f.transaction.read((s) => {
        s.sequence++;
      }),
    ).rejects.toThrow();
    expect(await f.transaction.read((s) => s.sequence)).toBe(0);
    expect(f.counts()).toEqual({ loads: 2, writes: 0 });
  });
  it('serializes reads with writes and invalidates the old view immediately', async () => {
    const f = fixture(),
      seen: number[] = [];
    await Promise.all([
      f.transaction.read((s) => seen.push(s.sequence)),
      f.transaction((s) => {
        s.sequence++;
        s.items.push('valid');
      }),
      f.transaction.read((s) => seen.push(s.sequence)),
    ]);
    expect(seen).toEqual([0, 1]);
    expect(await f.transaction.read((s) => s.items)).toEqual(['valid']);
  });
  it('does not rehash or revalidate read-only callbacks', async () => {
    let digests = 0,
      checks = 0;
    const value = { sequence: 0, items: [] as string[] },
      tx = transactionAggregateSession({
        active: () => {},
        load: async () => ({ value, digest: surferDigest(value), revision: 0 }),
        digest: (s) => {
          digests++;
          return surferDigest(s);
        },
        validate: () => {
          checks++;
        },
        persist: async () => {
          throw Error('unexpected write');
        },
      });
    for (let i = 0; i < 4; i++) expect(await tx.read((s) => s.sequence)).toBe(0);
    expect({ digests, checks }).toEqual({ digests: 0, checks: 0 });
  });
  it('keeps read-view callback microtasks from modifying subsequent reads', async () => {
    const f = fixture(),
      errors: unknown[] = [];
    await f.transaction.read((s) => {
      queueMicrotask(() => {
        try {
          s.items.push('late');
        } catch (e) {
          errors.push(e);
        }
      });
      return s.sequence;
    });
    await Promise.resolve();
    expect(errors).toHaveLength(1);
    expect(await f.transaction.read((s) => s.items)).toEqual([]);
  });
  it('expires queued and already loaded read views', async () => {
    const f = fixture();
    await f.transaction.read((s) => s.sequence);
    const next = f.transaction.read((s) => s.sequence);
    f.expire();
    await expect(next).rejects.toThrow('expired');
    expect(() => f.transaction.read((s) => s.sequence)).toThrow('expired');
  });
  for (const [name, value] of [
    ['Map', new Map()],
    ['Date', new Date()],
    [
      'accessor',
      Object.defineProperty({}, 'secret', {
        enumerable: true,
        get: () => {
          throw Error('accessor invoked');
        },
      }),
    ],
  ] as const)
    it('rejects unsupported read snapshot ' + name, async () => {
      const tx = transactionAggregateSession({
        active: () => {},
        load: async () => ({ value, digest: 'trusted-loader', revision: 0 }),
        digest: () => '',
        validate: () => {},
        persist: async () => 0,
      });
      await expect(tx.read((x) => x)).rejects.toThrow(
        name === 'accessor' ? 'accessors' : 'plain JSON',
      );
    });
  it('loads once and writes through every mutation with the checked revision', async () => {
    const f = fixture();
    for (let i = 0; i < 3; i++)
      await f.transaction((s) => {
        s.items.push(String(i));
        s.sequence++;
      });
    expect(await f.transaction((s) => s.items)).toEqual(['0', '1', '2']);
    expect(f.counts()).toEqual({ loads: 1, writes: 3 });
    expect(f.db().revision).toBe(3);
  });
  it('serializes concurrently requested operations', async () => {
    const f = fixture();
    await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        f.transaction((s) => {
          s.items.push(String(i));
          s.sequence++;
        }),
      ),
    );
    expect(f.db().value.items).toEqual(['0', '1', '2', '3', '4', '5', '6', '7']);
    expect(f.counts()).toEqual({ loads: 1, writes: 8 });
  });
  it('rejects unchanged-sequence mutations and reloads after the error', async () => {
    const f = fixture();
    await expect(
      f.transaction((s) => {
        s.items.push('forged');
      }),
    ).rejects.toThrow('transition');
    expect(await f.transaction((s) => s.items)).toEqual([]);
    expect(f.counts()).toEqual({ loads: 2, writes: 0 });
  });
  it('does not expose the private snapshot through callback or result references', async () => {
    const f = fixture();
    let escaped: ReturnType<typeof f.db>['value'] | undefined;
    const output = await f.transaction((s) => {
      s.sequence++;
      s.items.push('valid');
      escaped = s;
      return s;
    });
    escaped!.items.push('escaped');
    output.items.push('result');
    expect(await f.transaction((s) => s.items)).toEqual(['valid']);
    expect(f.db().value.items).toEqual(['valid']);
  });
  it('captures validated state before callback microtasks can mutate a draft during SQL await', async () => {
    const f = fixture();
    await f.transaction((s) => {
      s.sequence++;
      s.items.push('valid');
      queueMicrotask(() => s.items.push('late'));
    });
    expect(f.db().value.items).toEqual(['valid']);
    expect(await f.transaction((s) => s.items)).toEqual(['valid']);
  });
  it('drops failed callback drafts without persisting partial changes', async () => {
    const f = fixture();
    await expect(
      f.transaction((s) => {
        s.sequence++;
        s.items.push('partial');
        throw Error('callback failed');
      }),
    ).rejects.toThrow('callback');
    expect(await f.transaction((s) => s.items)).toEqual([]);
    expect(f.counts().writes).toBe(0);
  });
  it('expires already populated snapshots and queued operations', async () => {
    const f = fixture();
    await f.transaction((s) => s.items);
    const queued = f.transaction((s) => s.items);
    f.expire();
    await expect(queued).rejects.toThrow('expired');
    expect(() => f.transaction((s) => s.items)).toThrow('expired');
  });
  it('rejects a stale write CAS and reloads the owner row after failure', async () => {
    const f = fixture();
    await f.transaction((s) => s.items);
    f.external();
    await expect(
      f.transaction((s) => {
        s.sequence++;
        s.items.push('stale');
      }),
    ).rejects.toThrow('CAS');
    expect(await f.transaction((s) => s.items)).toEqual(['external']);
    expect(f.counts().loads).toBe(2);
  });
});
