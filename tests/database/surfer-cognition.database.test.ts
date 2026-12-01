import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import {
  ShotgunSurferSourceBridgeV2,
  ShotgunSurferCognitiveSource,
} from '../../adapters/surfer-shotgun-bridge/src/index.js';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import {
  SurferExecutionLedger,
  SurferCognitiveRouter,
  SurferLedgerPlanningBudget,
} from '../../modules/surfer-execution/src/index.js';
import { anchorRefOf } from '../../modules/surfer-core/src/cognition.js';
import {
  SURFER_SEMANTIC_FIELDS,
  type SurferSemanticFrameProposal,
  type SurferCognitiveRouteRequest,
  type SurferCognitiveValidationPort,
} from '../../packages/contracts/src/surfer-cognition.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  migrateSurferSourceDatabase,
  createSurferSourceFixture,
} from '../helpers/surfer-source-database.js';
import { executionPolicy, executionRequest } from '../helpers/surfer-execution-contracts.js';
import {
  cognitiveRoutingPolicy,
  fixtureCognitiveValidation,
} from '../helpers/surfer-cognitive-fixture.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)(
  'Surfer cognitive Source/budget integration in isolated PostgreSQL',
  () => {
    let pool: Pool,
      principalId: string,
      sessions: PostgresSurferSourceSession,
      bridge: ShotgunSurferSourceBridgeV2,
      source: ShotgunSurferCognitiveSource;
    beforeAll(async () => {
      const u = new URL(target!);
      if (
        u.hostname !== '127.0.0.1' ||
        u.username !== 'surfer_test' ||
        u.pathname !== '/shotgun_test_surfer'
      )
        throw new Error('Disposable Surfer DB only.');
      await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
      pool = new Pool({
        connectionString: target,
        max: 5,
        statement_timeout: 10000,
        connectionTimeoutMillis: 5000,
      });
      const migrations = await migrateSurferSourceDatabase(pool);
      await mkdir('.data/surfer-cognition-postgres', { recursive: true });
      await writeFile(
        '.data/surfer-cognition-postgres/schema.json',
        JSON.stringify({
          migrations,
          version: (await pool.query('SELECT version() AS version')).rows[0].version,
        }),
      );
      principalId = (
        await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
          accountId: 'surfer-cognition-' + randomUUID(),
        })
      ).principalId;
      sessions = new PostgresSurferSourceSession(pool);
      bridge = new ShotgunSurferSourceBridgeV2(sessions);
      source = new ShotgunSurferCognitiveSource(bridge);
    }, 60000);
    afterAll(async () => {
      if (pool) await pool.end();
    });
    async function setup(
      text = '# 질량 조건\n\n😀 표본 질량은 3000 g이다.',
      literal = '3000 g',
      targetUnit: string | null = 'kg',
    ) {
      const f = await createSurferSourceFixture(pool, principalId),
        stored = await f.source(text, { mediaType: 'text/markdown' });
      const material = await sessions.withSnapshotV2(
        f.request,
        async (s) => (await s.readMaterialV2(stored.sourceId)).material,
      );
      const e = material.evidence.find(
        (e) =>
          e.pointer !== '' &&
          e.quote.exact.includes(literal) &&
          e.selectors?.some((s) => s.type === 'MarkdownHeadingContext'),
      )!;
      const start = unicodeLength(e.quote.exact.slice(0, e.quote.exact.indexOf(literal))),
        selection = {
          sourceId: stored.sourceId,
          evidenceId: e.evidenceId,
          start,
          end: start + unicodeLength(literal),
          targetUnit,
        };
      const view = await source.observe(f.request, {
        schemaVersion: '1.0.0',
        selections: [selection],
      });
      const p = executionPolicy({ allowedSpaceIds: [f.projectId] }),
        ledger = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), p);
      const router = new SurferCognitiveRouter(
        source,
        new SurferLedgerPlanningBudget(ledger),
        cognitiveRoutingPolicy(),
      );
      const request: SurferCognitiveRouteRequest = {
        schemaVersion: '1.0.0',
        operationId: randomUUID(),
        intent: 'SOURCE_QUOTE',
        basis: view.basis,
        selections: [selection],
        frame: null,
      };
      return { ...f, stored, material, selection, view, p, ledger, router, routeRequest: request };
    }
    function fixtureFrame(f: Awaited<ReturnType<typeof setup>>): SurferSemanticFrameProposal {
      const ref = anchorRefOf(f.view.anchors[0]!);
      return {
        schemaVersion: '1.0.0',
        frameId: randomUUID(),
        viewDigest: f.view.viewDigest,
        anchorRefs: [ref],
        fields: SURFER_SEMANTIC_FIELDS.map((name) => ({
          name,
          state: 'RESOLVED',
          value: `ISOLATED_FIXTURE_${name}`,
          anchorRefs: [ref],
        })),
        producer: {
          modelRevision: 'NO_MODEL_FIXTURE',
          promptRevision: 'fixture-1',
          executionRef: 'fixture-1',
        },
      };
    }
    it('builds real Unicode/Markdown/Evidence anchors and keeps raw and normalized values separate', async () => {
      const f = await setup(),
        a = f.view.anchors[0]!;
      expect(a.source.originalAssetId).toBe(f.stored.assetReference.assetId);
      expect(a.source.sourceVersionId).toBe(f.stored.sourceVersionId);
      expect(a.source.revisionId).toBe(f.stored.revisionId);
      expect(a.source.evidenceId).toBe(f.selection.evidenceId);
      expect(a.position.start).toBe(unicodeLength('# 질량 조건\n\n😀 표본 질량은 '));
      expect(a.rawLiteral).toBe('3000 g');
      expect(a.selectors.some((s) => s.type === 'MarkdownHeadingContext')).toBe(true);
      expect(a.observed).toMatchObject({ kind: 'NUMBER', decimal: '3000', unit: 'g' });
      expect(a.normalization).toMatchObject({
        state: 'RESOLVED',
        normalizedValue: '3',
        normalizedUnit: 'kg',
      });
      expect(a.semanticAssessment).toBe('NOT_EVALUATED');
    });
    it('rechecks current Source before producing a quote-only plan without provider dispatch', async () => {
      const f = await setup(),
        d = await f.router.plan(f.request, f.routeRequest);
      expect(d.path).toBe('DIRECT_SOURCE');
      expect(d.conclusionMode).toBe('SOURCE_QUOTE_ONLY');
      expect(d.executionAuthority).toBe('PLAN_ONLY_NO_DISPATCH_PERMISSION');
      expect((await f.ledger.snapshot()).state.records).toHaveLength(0);
      expect(d.sourceReceipt?.projectId).toBe(f.projectId);
    });
    it('keeps unvalidated complete-looking meaning off the product rule path', async () => {
      const f = await setup(),
        d = await f.router.plan(f.request, {
          ...f.routeRequest,
          intent: 'RULE_QUERY',
          frame: fixtureFrame(f),
        });
      expect(d.path).toBe('DEEP_INTERPRETATION');
      expect(d.validationLevel).toBe('NOT_EVALUATED');
      expect(d.learningScheduled).toBe(false);
    });
    it('routes actual-source missing/ambiguous/unsupported proposals without treating them as correct meaning', async () => {
      const f = await setup(),
        frame = fixtureFrame(f),
        ref = frame.anchorRefs[0]!;
      frame.fields[0] = { name: 'SUBJECT', state: 'MISSING', reason: 'unresolved', anchorRefs: [] };
      expect(
        (await f.router.plan(f.request, { ...f.routeRequest, intent: 'RULE_QUERY', frame })).path,
      ).toBe('ACTIVE_INQUIRY');
      frame.fields[0] = {
        name: 'SUBJECT',
        state: 'AMBIGUOUS',
        candidates: [
          { value: 'A', anchorRefs: [ref] },
          { value: 'B', anchorRefs: [ref] },
        ],
      };
      expect(
        (await f.router.plan(f.request, { ...f.routeRequest, intent: 'RULE_QUERY', frame })).path,
      ).toBe('DEEP_INTERPRETATION');
      frame.fields[0] = {
        name: 'SUBJECT',
        state: 'UNMODELED',
        reason: 'unsupported',
        anchorRefs: [ref],
      };
      expect(
        (await f.router.plan(f.request, { ...f.routeRequest, intent: 'RULE_QUERY', frame })).path,
      ).toBe('UNMODELED_OR_PARTIAL');
    });
    it('refuses fixture validation as product authority but exercises isolated applicability and pending mandatory audit', async () => {
      const f = await setup(),
        req = { ...f.routeRequest, intent: 'RULE_QUERY', frame: fixtureFrame(f) };
      const high: SurferCognitiveValidationPort = {
        inspect: (v, frame, i) => {
          const r = fixtureCognitiveValidation.inspect(v, frame, i);
          r.rule.impact = 'HIGH';
          return r;
        },
      };
      const product = new SurferCognitiveRouter(
        source,
        new SurferLedgerPlanningBudget(f.ledger),
        cognitiveRoutingPolicy(),
        high,
      );
      expect((await product.plan(f.request, req)).path).toBe('DEEP_INTERPRETATION');
      const isolated = new SurferCognitiveRouter(
          source,
          new SurferLedgerPlanningBudget(f.ledger),
          cognitiveRoutingPolicy({ mode: 'ISOLATED_CONTRACT' }),
          high,
        ),
        d = await isolated.plan(f.request, req);
      expect(d.path).toBe('VALIDATED_RULE_APPLY');
      expect(d.mode).toBe('ISOLATED_CONTRACT');
      expect(d.audit).toMatchObject({ mandatory: true, status: 'PENDING_INDEPENDENT_CHECK' });
    });
    it('blocks revoked membership before cancellation or budget status can mask a Source denial', async () => {
      const f = await setup();
      await pool.query(
        'DELETE FROM auth.project_memberships WHERE principal_id=$1 AND project_id=$2',
        [principalId, f.projectId],
      );
      const c = new AbortController();
      c.abort();
      const d = await f.router.plan(f.request, f.routeRequest, c.signal);
      expect(d.path).toBe('BLOCKED_ACCESS_OR_REVOKED');
      expect(d.sourceReceipt).toBeNull();
      expect(JSON.stringify(d)).not.toContain('3000');
    });
    it('does not treat a changed Source version as current observations or send it to DEEP', async () => {
      const f = await setup();
      await f.source('수정된 새 원문.', { sourceId: f.stored.sourceId });
      const d = await f.router.plan(f.request, f.routeRequest);
      expect(d.path).toBe('SOURCE_OR_CURRENTNESS_UNAVAILABLE');
      expect(d.viewDigest).toBeNull();
    });
    it('preserves anchor identity across an unrelated Source watermark change', async () => {
      const f = await setup();
      await f.source('독립적인 다른 문서.');
      const d = await f.router.plan(f.request, f.routeRequest);
      expect(d.path).toBe('DIRECT_SOURCE');
      expect(d.viewDigest).toBe(f.view.viewDigest);
      expect(d.sourceReceipt?.sourceSnapshotDigest).not.toBe(
        f.view.readReceipt.sourceSnapshotDigest,
      );
    });
    it('detects behind-metadata Evidence tampering on a warm cache and emits no source payload', async () => {
      const f = await setup();
      await f.router.plan(f.request, f.routeRequest);
      await pool.query(
        "UPDATE evidence.spans SET quote=jsonb_set(quote,'{exact}',to_jsonb(replace(quote->>'exact','3000','4000'))) WHERE evidence_id=$1",
        [f.selection.evidenceId],
      );
      const d = await f.router.plan(f.request, f.routeRequest);
      expect(d.path).toBe('SOURCE_OR_CURRENTNESS_UNAVAILABLE');
      expect(d.sourceReceipt).toBeNull();
    });
    it('rejects caller authority flags, altered anchors and selectors outside the current issued basis', async () => {
      const f = await setup();
      await expect(
        f.router.plan(f.request, { ...f.routeRequest, hasValidAccess: true }),
      ).rejects.toThrow();
      const frame = fixtureFrame(f);
      frame.anchorRefs[0]!.digest = surferDigest('changed');
      await expect(
        f.router.plan(f.request, { ...f.routeRequest, intent: 'RULE_QUERY', frame }),
      ).rejects.toThrow('current');
      await expect(
        f.router.plan(f.request, {
          ...f.routeRequest,
          selections: [{ ...f.selection, sourceId: randomUUID() }],
        }),
      ).rejects.toThrow('validated Source basis');
    });
    it('sees shared durable unknown reservations as advisory backpressure without claiming settlement', async () => {
      const f = await setup(),
        policy = { ...f.p, maxConcurrent: 1 },
        ledger = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), {
          ...policy,
          budgetId: randomUUID(),
        });
      const r = (await ledger.reserve(executionRequest({ spaceId: f.projectId }))).record,
        c = await ledger.dispatch(r.reservationId, f.projectId);
      await ledger.markUnknown(r.reservationId, f.projectId, c.record.dispatchToken!);
      const router = new SurferCognitiveRouter(
        source,
        new SurferLedgerPlanningBudget(ledger),
        cognitiveRoutingPolicy(),
      );
      const d = await router.plan(f.request, f.routeRequest);
      expect(d.path).toBe('YIELDED_OR_CANCELLED');
      expect((await ledger.read(r.reservationId, f.projectId)).state).toBe('OUTCOME_UNKNOWN');
    });
    it('keeps dimension mismatch partial and preserves audit generation/sampling on repeated actual-source plans', async () => {
      const f = await setup('# 단위\n\n😀 길이는 1 m이다.', '1 m', 'kg');
      expect(
        (await f.router.plan(f.request, { ...f.routeRequest, intent: 'INTERPRET' })).path,
      ).toBe('UNMODELED_OR_PARTIAL');
      const p = cognitiveRoutingPolicy();
      p.audit.rateBasisPoints = 10000;
      const router = new SurferCognitiveRouter(source, new SurferLedgerPlanningBudget(f.ledger), p),
        a = await router.plan(f.request, f.routeRequest),
        b = await router.plan(f.request, f.routeRequest);
      expect(a.audit).toEqual(b.audit);
      expect(a.audit.status).toBe('PENDING_INDEPENDENT_CHECK');
      expect(a.learningScheduled).toBe(false);
    });
    it('rejects an asynchronous composition callback instead of publishing a result outside its Source view', async () => {
      const f = await setup();
      await expect(
        bridge.withCurrentBasis(f.request, f.view.basis, async () => ({ notAllowed: true })),
      ).rejects.toThrow();
      expect((await f.router.plan(f.request, f.routeRequest)).path).toBe('DIRECT_SOURCE');
    });
  },
);
