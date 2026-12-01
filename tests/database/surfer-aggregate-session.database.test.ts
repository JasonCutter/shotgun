import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { bindSurferKnowledgeSession } from '../../adapters/surfer-knowledge-postgres/src/session.js';
import { bindSurferBindingSessionV2 } from '../../adapters/surfer-binding-postgres/src/session.js';
import {
  emptySurferKnowledgeState,
  type SurferKnowledgeStorePort,
} from '../../packages/contracts/src/surfer-knowledge.js';
import {
  emptySurferBindingStateV2,
  type SurferBindingStorePortV2,
} from '../../packages/contracts/src/surfer-source-binding-v2.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { surferKnowledgeContracts } from '../helpers/surfer-knowledge-contracts.js';
import { surferBindingContracts } from '../helpers/surfer-binding-contracts.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Row-locked Source aggregate sessions on actual PostgreSQL', () => {
  let pool: Pool;
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.pathname !== '/shotgun_test_surfer' || u.username !== 'surfer_test')
      throw Error('Disposable DB only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
    for (const name of ['141_surfer_knowledge_owner.sql', '143_surfer_source_binding_v2.sql'])
      await pool.query(await readFile('db/migrations/' + name, 'utf8'));
  });
  afterAll(async () => {
    await pool?.end();
  });
  async function scope<T>(apply: (client: PoolClient, active: () => void) => Promise<T>) {
    const c = await pool.connect();
    let open = true;
    const active = () => {
      if (!open) throw Error('expired session');
    };
    try {
      await c.query('BEGIN');
      const result = await apply(c, active);
      await c.query('COMMIT');
      return result;
    } catch (error) {
      await c.query('ROLLBACK');
      throw error;
    } finally {
      open = false;
      c.release();
    }
  }
  const knowledge = (): SurferKnowledgeStorePort => ({
    transaction: (space, apply) =>
      scope((c, active) => bindSurferKnowledgeSession(c, space, active).transaction(space, apply)),
  });
  const binding = (): SurferBindingStorePortV2 => ({
    transaction: (space, apply) =>
      scope((c, active) => bindSurferBindingSessionV2(c, space, active).transaction(space, apply)),
  });
  surferKnowledgeContracts('Session factory common Knowledge replacement contract', knowledge);
  surferBindingContracts('Session factory common binding replacement contract', binding);
  it('locks and loads each aggregate only once while continuing logical read checks', async () => {
    await scope(async (c, active) => {
      const id = randomUUID(),
        counts = { knowledge: 0, binding: 0 };
      const traced = new Proxy(c, {
        get(client, key) {
          if (key === 'query')
            return (...args: unknown[]) => {
              const sql = typeof args[0] === 'string' ? args[0] : '';
              if (sql.includes('FOR UPDATE')) {
                if (sql.includes('source_binding_v2')) counts.binding++;
                else if (sql.includes('space_state')) counts.knowledge++;
              }
              return Reflect.apply(client.query, client, args);
            };
          const value = Reflect.get(client, key);
          return typeof value === 'function' ? value.bind(client) : value;
        },
      });
      const k = bindSurferKnowledgeSession(traced, id, active),
        b = bindSurferBindingSessionV2(traced, id, active);
      for (let i = 0; i < 6; i++) {
        expect(await k.transaction(id, (s) => s.sequence)).toBe(0);
        expect(await b.transaction(id, (s) => s.sequence)).toBe(0);
      }
      expect(counts).toEqual({ knowledge: 1, binding: 1 });
    });
  });
  it('persists every mutation immediately with a valid owner digest inside the same transaction', async () => {
    await scope(async (c, active) => {
      const id = randomUUID(),
        k = bindSurferKnowledgeSession(c, id, active),
        b = bindSurferBindingSessionV2(c, id, active);
      for (let i = 1; i <= 3; i++) {
        await k.transaction(id, (s) => {
          s.authorityEpoch = i;
          s.sequence++;
        });
        await b.transaction(id, (s) => {
          s.watermarks.push({
            principalId: String(i),
            sourceSnapshotDigest: surferDigest(i),
            observedAt: '2026-10-28T00:00:00.000Z',
          });
          s.sequence++;
        });
        for (const table of ['space_state', 'source_binding_v2']) {
          const row = (
            await c.query(
              'SELECT revision,payload,digest FROM surfer_knowledge.' +
                table +
                ' WHERE space_id=$1',
              [id],
            )
          ).rows[0];
          expect(Number(row.revision)).toBe(i);
          expect(row.digest).toBe(surferDigest(row.payload));
        }
      }
    });
  });
  it('rejects foreign spaces and expired cached capabilities', async () => {
    let escaped: SurferKnowledgeStorePort | undefined, bound: SurferBindingStorePortV2 | undefined;
    const id = randomUUID();
    await scope(async (c, active) => {
      escaped = bindSurferKnowledgeSession(c, id, active);
      bound = bindSurferBindingSessionV2(c, id, active);
      await escaped.transaction(id, (s) => s.sequence);
      await bound.transaction(id, (s) => s.sequence);
      expect(() => escaped!.transaction('other', (s) => s.sequence)).toThrow('cross');
      expect(() => bound!.transaction('other', (s) => s.sequence)).toThrow('cross');
    });
    expect(() => escaped!.transaction(id, (s) => s.sequence)).toThrow('expired');
    expect(() => bound!.transaction(id, (s) => s.sequence)).toThrow('expired');
  });
  it('isolates callback/result references and microtasks from both cached and persisted state', async () => {
    await scope(async (c, active) => {
      const id = randomUUID(),
        k = bindSurferKnowledgeSession(c, id, active);
      let saved: ReturnType<typeof emptySurferKnowledgeState> | undefined;
      const result = await k.transaction(id, (s) => {
        s.sequence++;
        s.authorityEpoch = 7;
        saved = s;
        queueMicrotask(() => {
          s.authorityEpoch = 99;
        });
        return s;
      });
      saved!.authorityEpoch = 88;
      result.authorityEpoch = 66;
      expect(await k.transaction(id, (s) => s.authorityEpoch)).toBe(7);
      expect(
        (await c.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [id]))
          .rows[0].payload.authorityEpoch,
      ).toBe(7);
    });
  });
  it('rejects unchanged-sequence tampering and recovers after callback exceptions without partial writes', async () => {
    await scope(async (c, active) => {
      const id = randomUUID(),
        k = bindSurferKnowledgeSession(c, id, active),
        b = bindSurferBindingSessionV2(c, id, active);
      await expect(
        k.transaction(id, (s) => {
          s.authorityEpoch = 9;
        }),
      ).rejects.toBeDefined();
      await expect(
        b.transaction(id, (s) => {
          s.watermarks.push({ principalId: 'x', sourceSnapshotDigest: 'x', observedAt: 'x' });
        }),
      ).rejects.toBeDefined();
      await expect(
        k.transaction(id, (s) => {
          s.sequence++;
          throw Error('callback failure');
        }),
      ).rejects.toThrow('callback');
      expect(await k.transaction(id, (s) => s.authorityEpoch)).toBe(0);
      expect(await b.transaction(id, (s) => s.watermarks.length)).toBe(0);
    });
  });
  it('detects write CAS conflicts and reloads a valid row after the failed operation', async () => {
    await scope(async (c, active) => {
      const id = randomUUID(),
        k = bindSurferKnowledgeSession(c, id, active);
      await k.transaction(id, (s) => s.sequence);
      const external = { ...emptySurferKnowledgeState(id), sequence: 1, authorityEpoch: 11 };
      await c.query(
        'UPDATE surfer_knowledge.space_state SET revision=1,payload=$2::jsonb,digest=$3 WHERE space_id=$1',
        [id, JSON.stringify(external), surferDigest(external)],
      );
      await expect(
        k.transaction(id, (s) => {
          s.sequence++;
          s.authorityEpoch = 12;
        }),
      ).rejects.toThrow('revision');
      expect(await k.transaction(id, (s) => s.authorityEpoch)).toBe(11);
    });
  });
  it('does not serve a cached read after a failed SQL write aborts the transaction', async () => {
    await expect(
      scope(async (c, active) => {
        const id = randomUUID(),
          k = bindSurferKnowledgeSession(c, id, active);
        await k.transaction(id, (s) => s.sequence);
        await c.query(
          "CREATE FUNCTION pg_temp.fail_aggregate_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected aggregate write'; END $$",
        );
        await c.query(
          'CREATE TRIGGER fail_aggregate_write BEFORE UPDATE ON surfer_knowledge.space_state FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_aggregate_write()',
        );
        await expect(
          k.transaction(id, (s) => {
            s.sequence++;
          }),
        ).rejects.toThrow('injected');
        await expect(k.transaction(id, (s) => s.sequence)).rejects.toBeDefined();
        throw Error('rollback aborted transaction');
      }),
    ).rejects.toThrow('rollback');
  });
  for (const table of ['space_state', 'source_binding_v2'])
    it('rejects a corrupt first load for ' + table, async () => {
      const id = randomUUID(),
        value =
          table === 'space_state' ? emptySurferKnowledgeState(id) : emptySurferBindingStateV2(id);
      await pool.query(
        'INSERT INTO surfer_knowledge.' +
          table +
          '(space_id,revision,payload,digest) VALUES ($1,0,$2::jsonb,$3)',
        [id, JSON.stringify(value), surferDigest('forged')],
      );
      await expect(
        scope((c, active) =>
          table === 'space_state'
            ? bindSurferKnowledgeSession(c, id, active).transaction(id, (s) => s.sequence)
            : bindSurferBindingSessionV2(c, id, active).transaction(id, (s) => s.sequence),
        ),
      ).rejects.toThrow('digest');
    });
  it('reloads after commit/rollback and preserves row-lock serialization across clients', async () => {
    const id = randomUUID();
    await scope(async (c, active) => {
      const k = bindSurferKnowledgeSession(c, id, active);
      await k.transaction(id, (s) => {
        s.authorityEpoch = 1;
        s.sequence++;
      });
    });
    await expect(
      scope(async (c, active) => {
        const k = bindSurferKnowledgeSession(c, id, active);
        await k.transaction(id, (s) => {
          s.authorityEpoch = 99;
          s.sequence++;
        });
        throw Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    await Promise.all(
      [0, 1].map(() =>
        scope(async (c, active) => {
          const k = bindSurferKnowledgeSession(c, id, active);
          await k.transaction(id, (s) => {
            s.authorityEpoch++;
            s.sequence++;
          });
        }),
      ),
    );
    await scope(async (c, active) => {
      const k = bindSurferKnowledgeSession(c, id, active);
      expect(await k.transaction(id, (s) => s.authorityEpoch)).toBe(3);
    });
  });
});
