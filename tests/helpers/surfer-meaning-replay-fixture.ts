import { expect } from 'vitest';
import { SurferMeaningVerificationCodec } from '../../adapters/surfer-structure-extraction/src/meaning-verification.js';
import type { SurferCognitiveView } from '../../packages/contracts/src/surfer-cognition.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import type { SurferMeaningVerificationWork } from '../../packages/contracts/src/surfer-meaning-verification.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import { meaningVerifierFixture } from './surfer-meaning-verifier-fixture.js';

type ReplayCase = {
  id: string;
  passages: { text: string }[];
};

type SealedPrompt = {
  caseId: string;
  target: unknown;
  label: string;
  sourceGroups: number[];
  maxOutputTokens: number;
  generationDigest: string;
};

/** Replay prompt content with a test identity. The binding uses the test work's own digest. */
export function expectArchivedMeaningPrompts(
  revision: string,
  cases: readonly ReplayCase[],
  recipes: readonly SealedPrompt[],
) {
  expect(recipes).toHaveLength(cases.length);
  for (const recipe of recipes) {
    const input = cases.find(({ id }) => id === recipe.caseId);
    expect(input).toBeDefined();
    const [origin, witness] = input!.passages.map(({ text }) => text);
    const fixture = meaningVerifierFixture({ revision, origin, witness });
    const target = recipe.target as SurferMeaningVerificationWork['target'];
    const profile = {
      ...fixture.profile,
      maximum: { ...fixture.profile.maximum, outputTokens: recipe.maxOutputTokens },
    };
    const { digest: _, ...oldWork } = fixture.work;
    const work = {
      ...oldWork,
      profileDigest: surferDigest(profile),
      target,
      candidate: {
        ...oldWork.candidate,
        label: recipe.label,
        field: target.field.name,
        questionSpan: { start: 0, end: unicodeLength(recipe.label), quote: recipe.label },
      },
    };
    const view = {
      viewDigest: fixture.view.viewDigest,
      anchors: recipe.sourceGroups.map((group, index) => ({
        source: { sourceId: 'source-' + group },
        anchorId: 'source-' + group,
        position: { start: 0 },
        rawLiteral: input!.passages[index]!.text,
      })),
    } as SurferCognitiveView;
    const generation = new SurferMeaningVerificationCodec(
      { ...work, digest: surferDigest(work) },
      revision,
    ).generation(view, profile);
    const { verificationBinding, ...prompt } = JSON.parse(generation.prompt);
    expect(verificationBinding).toBe(surferDigest(work));
    expect(surferDigest({ ...generation, prompt: JSON.stringify(prompt) })).toBe(recipe.generationDigest);
  }
}
