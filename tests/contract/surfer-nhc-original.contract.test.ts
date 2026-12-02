import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compactSurferNhcArchiveCitations } from '../../adapters/surfer-memory-query/src/ask-rule-grounding.js';
import { readSurferNhcAdvisoryCases } from '../../modules/surfer-learning/src/nhc-advisory-records.js';
import { sha256Text } from '../../packages/contracts/src/document-evidence.js';
import type { SurferCognitiveView } from '../../packages/contracts/src/surfer-cognition.js';
import {
  SURFER_NHC_ADVISORY_DOMAIN,
  SURFER_NHC_SUSTAINED_WIND,
} from '../../packages/contracts/src/surfer-nhc-advisory.js';

const fixture = (name: string) =>
  readFileSync(
    new URL('../fixtures/surfer-nhc-advisory/full-' + name + '.txt', import.meta.url),
    'utf8',
  );

// Product coverage builds these anchors through the current Source bridge. This fixture isolates
// the parser's checks against conflicts and omitted spans in already constructed observations.
function sourceView(raw: string, pinnedHash = sha256Text(raw)) {
  const chars = Array.from(raw);
  const anchors = Array.from({ length: Math.ceil(chars.length / 2048) }, (_, index) => {
    const start = index * 2048;
    const end = Math.min(start + 2048, chars.length);
    return {
      position: { start, end },
      rawLiteral: chars.slice(start, end).join(''),
      source: {
        sourceId: 'source',
        sourceVersionId: 'version',
        sourceContentHash: pinnedHash,
        evidenceId: 'root',
      },
      scope: { spaceId: 'project', sensitivity: 'public', accessScope: ['owner'] },
    };
  });
  return {
    anchors,
    basis: { authority: { projectId: 'project' } },
  } as unknown as SurferCognitiveView;
}

describe('NHC complete archived documents', () => {
  it('keeps one exact citation for a full archive and preserves citations to distinct evidence', () => {
    const archive = sourceView(fixture('development')).anchors.map(({ source, rawLiteral }) => ({
      evidenceId: source.evidenceId,
      quote: rawLiteral,
    }));
    const features = { [SURFER_NHC_SUSTAINED_WIND]: { value: 75, unit: 'mph' } };
    expect(archive.length).toBeGreaterThan(16);
    expect(compactSurferNhcArchiveCitations(SURFER_NHC_ADVISORY_DOMAIN, archive, features)).toEqual(
      [{ evidenceId: 'root', quote: expect.stringContaining('MAXIMUM SUSTAINED WINDS...75 MPH') }],
    );
    const independent = [
      ...archive,
      { evidenceId: 'independent', quote: 'Another verified source' },
    ];
    expect(
      compactSurferNhcArchiveCitations(SURFER_NHC_ADVISORY_DOMAIN, independent, features),
    ).toEqual(independent);
  });

  it('uses the initial assessment in a discussion with a future hurricane-strength estimate', () => {
    const text = fixture('future-locked');
    const rows = readSurferNhcAdvisoryCases('test', sourceView(text), 'locked');
    const francine = rows.find(({ eventGroup }) => eventGroup.endsWith(':AL062024'));
    expect(rows).toHaveLength(16);
    expect(text).toMatch(/^ *12H[^\n]+75 MPH$/mu);
    expect(francine).toMatchObject({
      features: { [SURFER_NHC_SUSTAINED_WIND]: { unit: 'mph', value: 65 } },
      observedOutcome: false,
    });
    expect(() =>
      readSurferNhcAdvisoryCases(
        'test',
        sourceView(text.replace(/^INIT +09\/2100Z.+\n/mu, '')),
        'locked',
      ),
    ).toThrow(/consistent current sustained wind/);
  });

  it('rejects a revised bulletin whose current-wind summary contradicts its text', () => {
    const text = fixture('locked');
    const changed = text.replace(
      /^MAXIMUM SUSTAINED WINDS\.\.\.[0-9]+ MPH/mu,
      'MAXIMUM SUSTAINED WINDS...199 MPH',
    );
    expect(changed).not.toBe(text);
    expect(() => readSurferNhcAdvisoryCases('test', sourceView(changed), 'locked')).toThrow(
      /consistent current sustained wind/,
    );
    expect(() =>
      readSurferNhcAdvisoryCases('test', sourceView(changed, sha256Text(text)), 'locked'),
    ).toThrow(/consistent current sustained wind/);
  });

  it('requires a complete continuous set of observations for the original upload', () => {
    const view = sourceView(fixture('development'));
    expect(readSurferNhcAdvisoryCases('test', view, 'development')).toHaveLength(32);
    view.anchors.splice(1, 1);
    expect(() => readSurferNhcAdvisoryCases('test', view, 'development')).toThrow(
      /consistent current sustained wind/,
    );
  });
});
