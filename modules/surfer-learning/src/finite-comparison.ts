import type {
  SurferBoundedProposal,
  SurferBoundedLimits,
} from '../../../packages/contracts/src/surfer-bounded-induction.js';
import {
  surferDigest,
  type SurferLearningCase,
  type SurferExpression,
  type SurferObservation,
} from '../../../packages/contracts/src/surfer-learning.js';
import { evaluateSurferRule } from './rule-interpreter.js';
import { SURFER_EMPIRICAL_DEVELOPMENT_MINIMUM } from './empirical-policy.js';

function countBits(mask: bigint) {
  let count = 0;
  for (; mask; mask &= mask - 1n) count++;
  return count;
}
/** Shared finite search mechanics; callers decode and bind their own versioned requests. */
export function searchSurferFiniteComparison(
  rows: readonly SurferLearningCase[],
  limits: SurferBoundedLimits,
  selection?: 'EMPIRICAL_V1',
  mixedSearch: boolean | 'ranked-flat-and-mixed' = false,
  eligiblePrediction?: (mask: bigint) => boolean,
) {
  const keys = Object.keys(rows[0]!.features).sort();
  const statistics = {
    generatedAtoms: 0,
    distinctPredicates: 0,
    expressionsChecked: 0,
    primitiveEvaluations: 0,
    selectedClauses: 0,
  };
  const done = (
    status: SurferBoundedProposal['status'],
    reason: string,
    expression: SurferExpression | null = null,
    clauses = 0,
  ): Pick<SurferBoundedProposal, 'status' | 'reason' | 'expression' | 'statistics'> => ({
    status,
    expression,
    statistics: { ...statistics, selectedClauses: clauses },
    reason,
  });
  if (keys.length > limits.maxFeatures) return done('LIMIT_REACHED', 'FEATURE_LIMIT');
  for (const name of keys) {
    const first = rows[0]!.features[name]!;
    if (
      first.value === null ||
      (first.unit !== undefined && typeof first.value !== 'number') ||
      rows.some(
        (r) =>
          r.features[name]!.value === null ||
          typeof r.features[name]!.value !== typeof first.value ||
          r.features[name]!.unit !== first.unit,
      )
    )
      return done('UNSUPPORTED_DATA', 'MISSING_OR_MIXED_TYPE_OR_UNIT');
  }
  const observed = new Map<string, boolean>();
  for (const r of rows) {
    const key = surferDigest(r.features);
    if (!selection && observed.has(key) && observed.get(key) !== r.observedOutcome)
      return done('CONTRADICTORY_DATA', 'OPPOSITE_LABELS_FOR_IDENTICAL_FEATURES');
    observed.set(key, r.observedOutcome);
  }
  const all = (1n << BigInt(rows.length)) - 1n,
    target = rows.reduce((mask, r, i) => (r.observedOutcome ? mask | (1n << BigInt(i)) : mask), 0n);
  const negatives = all ^ target;
  if (selection && (!target || !negatives))
    return done('NO_FIT', 'EMPIRICAL_REQUIRES_BOTH_CLASSES');
  let best: { expression: SurferExpression; clauses: number; score: number } | undefined;
  const totalPositive = selection ? countBits(target) : 0;
  const totalNegative = rows.length - totalPositive;
  const canSearchMixed = mixedSearch && selection === 'EMPIRICAL_V1' && limits.maxClauses >= 3;
  const balancedScore = (positiveCorrect: number, negativeCorrect: number) =>
    positiveCorrect * totalNegative + negativeCorrect * totalPositive;
  const check = (
    mask: bigint,
    expression: () => SurferExpression,
    clauses: number,
  ): boolean | null => {
    if (statistics.expressionsChecked >= limits.maxExpressions) return null;
    statistics.expressionsChecked++;
    if (!selection) return mask === target;
    const positiveCorrect = countBits(mask & target);
    const negativeCorrect = countBits((all ^ mask) & negatives);
    if (
      positiveCorrect + negativeCorrect < SURFER_EMPIRICAL_DEVELOPMENT_MINIMUM ||
      positiveCorrect * 2 < totalPositive ||
      negativeCorrect * 2 < totalNegative ||
      (eligiblePrediction !== undefined && !eligiblePrediction(mask))
    )
      return false;
    const score = balancedScore(positiveCorrect, negativeCorrect);
    if (!best || score > best.score) best = { expression: expression(), clauses, score };
    return mask === target;
  };
  const proposed = (expression: SurferExpression, clauses: number) =>
    done(
      'PROPOSED',
      selection ? 'EMPIRICAL_DEVELOPMENT_CANDIDATE' : 'FIRST_DEVELOPMENT_CONSISTENT_EXPRESSION',
      expression,
      clauses,
    );
  const finish = (limit?: string) =>
    best
      ? proposed(best.expression, best.clauses)
      : limit
        ? done('LIMIT_REACHED', limit)
        : done('NO_FIT', 'NO_EXPRESSION_IN_BOUNDED_GRAMMAR');
  for (const value of [false, true]) {
    const expression = () => ({ op: 'literal' as const, value });
    const fits = check(value ? all : 0n, expression, 0);
    if (fits === null) return finish('EXPRESSION_LIMIT');
    if (fits) return proposed(expression(), 0);
  }
  const atoms: { expression: SurferExpression; mask: bigint }[] = [],
    seen = new Set<string>();
  for (const name of keys) {
    const first = rows[0]!.features[name]!,
      values = [
        ...new Set(
          rows.map((r) => r.features[name]!.value as Exclude<SurferObservation['value'], null>),
        ),
      ];
    values.sort((a, b) =>
      typeof a === 'number' && typeof b === 'number'
        ? a - b
        : JSON.stringify(a) < JSON.stringify(b)
          ? -1
          : JSON.stringify(a) > JSON.stringify(b)
            ? 1
            : 0,
    );
    const ops =
      typeof first.value === 'number'
        ? (['gte', 'lte', 'gt', 'lt', 'eq', 'ne'] as const)
        : (['eq', 'ne'] as const);
    for (const op of ops)
      for (const value of values) {
        if (
          statistics.generatedAtoms >= limits.maxAtoms ||
          statistics.primitiveEvaluations + rows.length > limits.maxPrimitiveEvaluations
        )
          return finish('ATOM_OR_PRIMITIVE_LIMIT');
        const expression: SurferExpression = {
          op,
          left: { op: 'field', name },
          right: {
            op: 'literal',
            value,
            ...(first.unit === undefined ? {} : { unit: first.unit }),
          },
        };
        statistics.generatedAtoms++;
        let mask = 0n;
        for (let i = 0; i < rows.length; i++) {
          statistics.primitiveEvaluations++;
          const e = evaluateSurferRule(expression, rows[i]!.features, { maxOperations: 512 });
          if (e.outcome === 'UNKNOWN') return done('UNSUPPORTED_DATA', 'PRIMITIVE_UNKNOWN');
          if (e.outcome === 'TRUE') mask |= 1n << BigInt(i);
        }
        if (mask === 0n || mask === all || seen.has(mask.toString())) continue;
        seen.add(mask.toString());
        atoms.push({ expression, mask });
        statistics.distinctPredicates = atoms.length;
        const fits = check(mask, () => expression, 1);
        if (fits === null) return finish('EXPRESSION_LIMIT');
        if (fits) return proposed(expression, 1);
      }
  }
  const pairs: { first: number; second: number; op: 'all' | 'any'; mask: bigint; score: number }[] =
    [];
  if (limits.maxClauses >= 2)
    for (let i = 0; i < atoms.length; i++)
      for (let j = i + 1; j < atoms.length; j++)
        for (const op of ['all', 'any'] as const) {
          const mask =
            op === 'all' ? atoms[i]!.mask & atoms[j]!.mask : atoms[i]!.mask | atoms[j]!.mask;
          const expression = (): SurferExpression => ({
            op,
            args: [atoms[i]!.expression, atoms[j]!.expression],
          });
          const fits = check(mask, expression, 2);
          if (fits === null) return finish('EXPRESSION_LIMIT');
          if (fits) return proposed(expression(), 2);
          if (
            canSearchMixed &&
            mask !== 0n &&
            mask !== all &&
            mask !== atoms[i]!.mask &&
            mask !== atoms[j]!.mask
          ) {
            pairs.push({
              first: i,
              second: j,
              op,
              mask,
              score: balancedScore(countBits(mask & target), countBits((all ^ mask) & negatives)),
            });
          }
        }
  if (canSearchMixed) {
    const includeFlat = mixedSearch === 'ranked-flat-and-mixed';
    // Stable sort preserves the existing atom/operation order for ties.
    pairs.sort((left, right) => right.score - left.score);
    for (const pair of pairs) {
      const opposite = pair.op === 'all' ? 'any' : 'all';
      const operations = includeFlat ? ([pair.op, opposite] as const) : ([opposite] as const);
      const pairArgs = [atoms[pair.first]!.expression, atoms[pair.second]!.expression];
      for (let i = 0; i < atoms.length; i++) {
        if (i === pair.first || i === pair.second) continue;
        const third = atoms[i]!;
        for (const op of operations) {
          const mask = op === 'all' ? pair.mask & third.mask : pair.mask | third.mask;
          const expression = (): SurferExpression => ({
            op,
            args:
              op === pair.op
                ? [...pairArgs, third.expression]
                : [{ op: pair.op, args: pairArgs }, third.expression],
          });
          const fits = check(mask, expression, 3);
          if (fits === null) return finish('EXPRESSION_LIMIT');
          if (fits) return proposed(expression(), 3);
        }
      }
    }
    return finish();
  }
  if (limits.maxClauses >= 3)
    for (let i = 0; i < atoms.length; i++)
      for (let j = i + 1; j < atoms.length; j++)
        for (let k = j + 1; k < atoms.length; k++)
          for (const op of ['all', 'any'] as const) {
            const mask =
                op === 'all'
                  ? atoms[i]!.mask & atoms[j]!.mask & atoms[k]!.mask
                  : atoms[i]!.mask | atoms[j]!.mask | atoms[k]!.mask,
              expression = (): SurferExpression => ({
                op,
                args: [atoms[i]!.expression, atoms[j]!.expression, atoms[k]!.expression],
              });
            const fits = check(mask, expression, 3);
            if (fits === null) return finish('EXPRESSION_LIMIT');
            if (fits) return proposed(expression(), 3);
          }
  return finish();
}
