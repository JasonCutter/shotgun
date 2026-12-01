import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresSurferKnowledgeStore } from '../../adapters/surfer-knowledge-postgres/src/index.js';
import { SurferKnowledgeService } from '../../modules/surfer-core/src/index.js';
import { sha256Text } from '../../packages/contracts/src/document-evidence.js';
import type { SurferKnowledgeCommand } from '../../packages/contracts/src/surfer-knowledge.js';
import { surferKnowledgeContracts } from '../helpers/surfer-knowledge-contracts.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL;
let pool: Pool;
let up: string, down: string;

describe.skipIf(!target)('Surfer isolated PostgreSQL owner', () => {
  beforeAll(async () => {
    const url = new URL(target!);
    if (
      url.hostname !== '127.0.0.1' ||
      url.pathname !== '/shotgun_test_surfer' ||
      url.username !== 'surfer_test'
    )
      throw new Error('Only the disposable Surfer database target is accepted.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({
      connectionString: target,
      max: 4,
      connectionTimeoutMillis: 5000,
      statement_timeout: 5000,
    });
    up = await readFile(
      new URL('../../db/migrations/141_surfer_knowledge_owner.sql', import.meta.url),
      'utf8',
    );
    down = await readFile(
      new URL('../../adapters/surfer-knowledge-postgres/rollback.sql', import.meta.url),
      'utf8',
    );
    await pool.query(
      'CREATE TABLE public.surfer_external_sentinel (id integer PRIMARY KEY); INSERT INTO public.surfer_external_sentinel VALUES (1)',
    );
    await pool.query(up);
  });
  afterAll(async () => {
    if (pool) await pool.end();
  });

  surferKnowledgeContracts(
    'PostgreSQL/memory replacement contract',
    () => new PostgresSurferKnowledgeStore(pool),
  );

  describe('PostgreSQL durability and migration', () => {
    const context = {
      spaceId: 'durability-contract',
      accessScope: ['team'],
      clearance: 'private' as const,
    };
    const command: SurferKnowledgeCommand = {
      action: 'OBSERVE_INPUT',
      operationId: 'persisted-input',
      expectedRevision: null,
      input: {
        inputId: 'source',
        revision: 1,
        kind: 'SOURCE',
        scope: { spaceId: context.spaceId, accessScope: ['team'], sensitivity: 'private' },
        contentDigest: sha256Text('original'),
        observedAt: '2026-10-27T01:00:00.000Z',
        retired: false,
        witnesses: [
          {
            sourceId: 'source',
            sourceVersionId: 'v1',
            evidenceId: 'e1',
            materialDigest: sha256Text('original'),
          },
        ],
      },
      affectedFootprints: [{ domain: 'quality', predicate: 'anomaly' }],
    };

    it('persists results across independent connections and detects state checksum drift', async () => {
      const first = await new SurferKnowledgeService(
        new PostgresSurferKnowledgeStore(pool),
      ).execute(command, context);
      const restarted = new Pool({ connectionString: target, max: 1 });
      try {
        expect(
          await new SurferKnowledgeService(new PostgresSurferKnowledgeStore(restarted)).execute(
            command,
            context,
          ),
        ).toEqual({ commit: first.commit, replayed: true });
      } finally {
        await restarted.end();
      }
      const stored = await pool.query<{ digest: string }>(
        'SELECT digest FROM surfer_knowledge.space_state WHERE space_id = $1',
        [context.spaceId],
      );
      await pool.query('UPDATE surfer_knowledge.space_state SET digest = $2 WHERE space_id = $1', [
        context.spaceId,
        sha256Text('corruption'),
      ]);
      await expect(
        new SurferKnowledgeService(new PostgresSurferKnowledgeStore(pool)).execute(
          command,
          context,
        ),
      ).rejects.toThrow('digest mismatch');
      await pool.query('UPDATE surfer_knowledge.space_state SET digest = $2 WHERE space_id = $1', [
        context.spaceId,
        stored.rows[0]!.digest,
      ]);
    });

    it('resolves a real committed write after simulated COMMIT acknowledgement loss', async () => {
      let lost = false;
      const lossyPool = new Proxy(pool, {
        get(targetPool, property) {
          if (property === 'connect')
            return async () => {
              const client = await targetPool.connect();
              return new Proxy(client, {
                get(targetClient, key) {
                  const member = Reflect.get(targetClient, key, targetClient);
                  if (key === 'query')
                    return async (...args: unknown[]) => {
                      const result: unknown = await Reflect.apply(member, targetClient, args);
                      if (args[0] === 'COMMIT' && !lost) {
                        lost = true;
                        throw new Error('simulated-commit-ack-loss');
                      }
                      return result;
                    };
                  return typeof member === 'function' ? member.bind(targetClient) : member;
                },
              });
            };
          const member = Reflect.get(targetPool, property, targetPool);
          return typeof member === 'function' ? member.bind(targetPool) : member;
        },
      });
      const nextContext = { ...context, spaceId: 'commit-ack-loss' };
      const next = {
        ...command,
        input: {
          ...command.input,
          scope: { ...command.input.scope, spaceId: nextContext.spaceId },
        },
      };
      await expect(
        new SurferKnowledgeService(new PostgresSurferKnowledgeStore(lossyPool)).execute(
          next,
          nextContext,
        ),
      ).rejects.toMatchObject({ code: 'OUTCOME_UNKNOWN' });
      const replay = await new SurferKnowledgeService(
        new PostgresSurferKnowledgeStore(pool),
      ).execute(next, nextContext);
      expect(replay.replayed).toBe(true);
      expect(replay.commit.sequence).toBe(1);
      expect(
        await new PostgresSurferKnowledgeStore(pool).transaction(
          nextContext.spaceId,
          (s) => s.commands.length,
        ),
      ).toBe(1);
    });

    it('reapplies the additive migration and rehearses rollback without changing a foreign sentinel', async () => {
      const before = await pool.query<{ count: string }>(
        'SELECT count(*)::text FROM surfer_knowledge.space_state',
      );
      expect(Number(before.rows[0]!.count)).toBeGreaterThan(0);
      await pool.query(up);
      expect(
        (await pool.query('SELECT count(*)::text FROM surfer_knowledge.space_state')).rows[0]
          ?.count,
      ).toBe(before.rows[0]!.count);
      await pool.query(down);
      expect(
        (await pool.query("SELECT to_regclass('surfer_knowledge.space_state') AS owner")).rows[0]
          ?.owner,
      ).toBeNull();
      expect((await pool.query('SELECT id FROM public.surfer_external_sentinel')).rows).toEqual([
        { id: 1 },
      ]);
      await pool.query(up);
      expect(
        (await pool.query('SELECT count(*)::text FROM surfer_knowledge.space_state')).rows[0]
          ?.count,
      ).toBe('0');
    });
  });
});
