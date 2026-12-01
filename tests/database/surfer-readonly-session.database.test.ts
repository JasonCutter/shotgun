import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { Pool, type PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import {
  migrateSurferSourceDatabase,
  createSurferSourceFixture,
} from '../helpers/surfer-source-database.js';
import { bindSurferKnowledgeSession } from '../../adapters/surfer-knowledge-postgres/src/session.js';
import { bindSurferBindingSessionV2 } from '../../adapters/surfer-binding-postgres/src/session.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import type { SurferKnowledgeStorePort } from '../../packages/contracts/src/surfer-knowledge.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Immutable transaction-local aggregate reads PostgreSQL', () => {
  let pool: Pool, principalId: string;
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable DB only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
    await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'readonly-source-owner',
      })
    ).principalId;
  });
  afterAll(async () => pool?.end());
  async function scope<T>(
    apply: (c: PoolClient, active: () => void) => Promise<T>,
    rollback = false,
  ) {
    const c = await pool.connect();
    let open = true;
    const active = () => {
      if (!open) throw Error('expired');
    };
    try {
      await c.query('BEGIN');
      const result = await apply(c, active);
      await c.query(rollback ? 'ROLLBACK' : 'COMMIT');
      return result;
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      open = false;
      c.release();
    }
  }
  it('keeps owner routed reads nonblocking while a writer holds both legacy aggregates', async () => {
    const fixture = await createSurferSourceFixture(pool, principalId);
    const sessions = new PostgresSurferSourceSession(pool);
    let release!: () => void;
    let locked!: () => void;
    const hold = new Promise<void>((resolve) => (release = resolve));
    const entered = new Promise<void>((resolve) => (locked = resolve));
    const writer = sessions.withSnapshotV2(fixture.request, async (session) => {
      await session.bindingStore.read!(fixture.projectId, (state) => state.sequence);
      locked();
      await hold;
    });
    try {
      await Promise.race([entered, writer]);
      const read = sessions.withRoutedSnapshot(fixture.request, 'READ', async (routed) => {
        if (routed.profile !== 'LEGACY') throw Error('Expected legacy Source storage');
        const { session } = routed;
        expect(session.readOnly).toBe(true);
        return Promise.all([
          session.store.read!(fixture.projectId, (state) => state.sequence),
          session.bindingStore.read!(fixture.projectId, (state) => state.sequence),
        ]);
      });
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const deadline = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(Error('Routed read waited on a legacy writer')), 2000);
        });
        expect(await Promise.race([read, deadline])).toEqual([0, 0]);
      } finally {
        clearTimeout(timer);
      }
    } finally {
      release();
      await writer;
    }
  });

  it('loads once,freezes nested rows and detaches results for both owners', async () => {
    await scope(async (c, active) => {
      const id = randomUUID(),
        k = bindSurferKnowledgeSession(c, id, active),
        b = bindSurferBindingSessionV2(c, id, active);
      let borrowed: unknown;
      const output = await k.read!(id, (s) => {
        borrowed = s.inputs;
        return s.inputs;
      });
      output.push({} as never);
      expect(Object.isFrozen(borrowed)).toBe(true);
      expect(await k.read!(id, (s) => s.inputs.length)).toBe(0);
      await expect(
        b.read!(id, (s) => {
          s.watermarks.push({} as never);
        }),
      ).rejects.toThrow();
      expect(await b.read!(id, (s) => s.watermarks)).toEqual([]);
    });
  });
  it('forwards immutable reads through the active Source facade and expires both capabilities', async () => {
    const actual = await createSurferSourceFixture(pool, principalId),
      source = new PostgresSurferSourceSession(pool);
    let k: SurferKnowledgeStorePort | undefined;
    let binding:
      Parameters<Parameters<typeof source.withSnapshotV2>[1]>[0]['bindingStore'] | undefined;
    await source.withSnapshotV2(actual.request, async (s) => {
      k = s.store;
      binding = s.bindingStore;
      expect(typeof k.read).toBe('function');
      expect(typeof binding.read).toBe('function');
      expect(await k.read!(s.snapshot.context.spaceId, (x) => x.sequence)).toBe(0);
      expect(await binding.read!(s.snapshot.context.spaceId, (x) => x.sequence)).toBe(0);
    });
    await expect(k!.read!(actual.projectId, (s) => s.sequence)).rejects.toThrow();
    await expect(binding!.read!(actual.projectId, (s) => s.sequence)).rejects.toThrow();
  });
  it('tracks unawaited Source read operations and rolls back the outer transaction', async () => {
    const actual = await createSurferSourceFixture(pool, principalId),
      source = new PostgresSurferSourceSession(pool),
      pending: Promise<unknown>[] = [];
    await expect(
      source.withSnapshotV2(actual.request, async (s) => {
        const p = s.store.read!(s.snapshot.context.spaceId, (x) => x.sequence);
        p.catch(() => {});
        pending.push(p);
        return 'unawaited';
      }),
    ).rejects.toThrow('unawaited');
    await Promise.allSettled(pending);
    expect(
      (
        await pool.query(
          'SELECT count(*)::int AS n FROM surfer_knowledge.space_state WHERE space_id=$1',
          [actual.projectId],
        )
      ).rows[0].n,
    ).toBe(0);
  });
  it('observes write-through revisions in serialized read/write order', async () => {
    await scope(async (c, active) => {
      const id = randomUUID(),
        k = bindSurferKnowledgeSession(c, id, active),
        seen: number[] = [];
      await Promise.all([
        k.read!(id, (s) => seen.push(s.authorityEpoch)),
        k.transaction(id, (s) => {
          s.authorityEpoch++;
          s.sequence++;
        }),
        k.read!(id, (s) => seen.push(s.authorityEpoch)),
      ]);
      expect(seen).toEqual([0, 1]);
      expect(
        (await c.query('SELECT revision FROM surfer_knowledge.space_state WHERE space_id=$1', [id]))
          .rows[0].revision,
      ).toBe('1');
    });
  });
  it('rejects cross-space and expired read capabilities', async () => {
    let retained: SurferKnowledgeStorePort | undefined;
    await scope(async (c, active) => {
      const id = randomUUID(),
        k = bindSurferKnowledgeSession(c, id, active);
      retained = k;
      expect(() => k.read!(randomUUID(), (s) => s.sequence)).toThrow('cross');
      expect(await k.read!(id, (s) => s.sequence)).toBe(0);
    });
    expect(() => retained!.read!('any', (s) => s.sequence)).toThrow('expired');
  });
  it('does not reuse an old transaction snapshot after rollback or an external committed change', async () => {
    const id = randomUUID();
    await scope(async (c, a) => {
      const k = bindSurferKnowledgeSession(c, id, a);
      await k.read!(id, (s) => s.sequence);
    });
    await scope(async (c, a) => {
      const k = bindSurferKnowledgeSession(c, id, a);
      await k.transaction(id, (s) => {
        s.sequence++;
        s.authorityEpoch++;
      });
    }, true);
    await scope(async (c, a) => {
      const k = bindSurferKnowledgeSession(c, id, a);
      expect(await k.read!(id, (s) => s.authorityEpoch)).toBe(0);
      await k.transaction(id, (s) => {
        s.sequence++;
        s.authorityEpoch++;
      });
    });
    await scope(async (c, a) =>
      expect(await bindSurferKnowledgeSession(c, id, a).read!(id, (s) => s.authorityEpoch)).toBe(1),
    );
  });
  it('still rejects a corrupt owner digest at the first read', async () => {
    const id = randomUUID();
    await scope(async (c, a) => {
      await bindSurferKnowledgeSession(c, id, a).read!(id, (s) => s.sequence);
    });
    await pool.query('UPDATE surfer_knowledge.space_state SET digest=$2 WHERE space_id=$1', [
      id,
      'sha256:' + '0'.repeat(64),
    ]);
    await expect(
      scope(async (c, a) => bindSurferKnowledgeSession(c, id, a).read!(id, (s) => s.sequence)),
    ).rejects.toThrow('digest mismatch');
  });
  it('still applies CAS on a write following a read and recovers after rollback', async () => {
    const id = randomUUID();
    await scope(async (c, a) => {
      const k = bindSurferKnowledgeSession(c, id, a);
      await k.read!(id, (s) => s.sequence);
    });
    await expect(
      scope(async (c, a) => {
        const k = bindSurferKnowledgeSession(c, id, a);
        await k.read!(id, (s) => s.sequence);
        const row = await c.query(
          'SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1',
          [id],
        );
        const next = { ...row.rows[0].payload, sequence: row.rows[0].payload.sequence + 1 };
        await c.query(
          'UPDATE surfer_knowledge.space_state SET revision=$2,payload=$3::jsonb,digest=$4 WHERE space_id=$1',
          [id, next.sequence, JSON.stringify(next), surferDigest(next)],
        );
        await k.transaction(id, (s) => {
          s.sequence++;
          s.authorityEpoch++;
        });
      }),
    ).rejects.toThrow('revision changed');
    await scope(async (c, a) =>
      expect(await bindSurferKnowledgeSession(c, id, a).read!(id, (s) => s.sequence)).toBe(0),
    );
  });
});
