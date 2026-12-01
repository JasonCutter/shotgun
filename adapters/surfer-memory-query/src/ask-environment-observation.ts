import {
  readSurferEnvironmentalReportText,
  type EnvironmentalReportTextSource,
} from '../../../modules/surfer-learning/src/environmental-report.js';
import {
  isSurferEnvironmentalObservationSource,
  MAX_SURFER_ENVIRONMENT_PDF_TEXT,
  SURFER_ENVIRONMENT_EXPOSURE_DOMAIN,
} from '../../../packages/contracts/src/surfer-ask-observation.js';

const tests = [
  { id: 'low-temperature', title: 'Low Temperature Test', question: /저온|\blow temperature\b/iu },
  {
    id: 'high-temperature',
    title: 'High Temperature Test',
    question: /고온|\bhigh temperature\b/iu,
  },
  {
    id: 'temperature-power-variation',
    title: 'Temperature/Power Variation Test',
    question: /온도\s*[/·ㆍ와]\s*전원|\btemperature\s*\/\s*power variation\b/iu,
  },
];
type Located = { start: number; end: number; quote: string };

/** Read only the requested test kind and operating mode from the selected report. */
export function readSurferEnvironmentalObservation(
  question: string,
  quote: string,
  source: EnvironmentalReportTextSource = 'EXCERPT',
):
  | {
      recordId: string;
      domain: string;
      entries: Map<string, string[]>;
      reasons: string[];
      measurementQuote?: string;
      locations?: {
        scope: Located;
        test: Located;
        measurement: Located;
        pageBreak?: { previousHeader: Located; nextHeader: Located; fragments: [Located, Located] };
      };
    }
  | undefined {
  if (
    source === 'EXCERPT'
      ? !isSurferEnvironmentalObservationSource(quote)
      : quote.length > MAX_SURFER_ENVIRONMENT_PDF_TEXT
  )
    return undefined;
  const report = readSurferEnvironmentalReportText(quote, source);
  if (!report.length) return undefined;
  const wording = question
    .replace(/비\s+가동/gu, '비가동')
    .replace(/\bnon[\s\p{Pd}]+operating\b/giu, 'non-operating');
  const modes = [
    /비가동|\bnon-operating\b/iu.test(wording) ? 'NON_OPERATING' : null,
    /(?<!비)가동|(?<!non-)\boperating\b/iu.test(wording) ? 'OPERATING' : null,
  ].filter((mode) => mode !== null);
  const requested = tests.filter(({ question: pattern }) => pattern.test(question));
  const entries = new Map<string, string[]>();
  const scope = {
    recordId: 'environmental-report',
    domain: SURFER_ENVIRONMENT_EXPOSURE_DOMAIN,
    entries,
  };
  if (/\d|이상|이하|미만|초과|합격|\b(?:above|below|pass|fail|exceeds?)\b/iu.test(question))
    return { ...scope, reasons: ['ENVIRONMENTAL_QUESTION_CONDITIONS_UNRESOLVED'] };
  if (modes.length !== 1 || requested.length !== 1)
    return { ...scope, reasons: ['ENVIRONMENTAL_SCOPE_NOT_SPECIFIED'] };
  const mode = modes[0]!,
    test = requested[0]!;
  const matching = report.filter((o) => o.scope.mode === mode && o.test.quote === test.title);
  if (!matching.length) return { ...scope, reasons: ['ENVIRONMENTAL_SCOPE_NOT_FOUND'] };
  const recordId = mode.toLowerCase().replace('_', '-') + '-' + test.id;
  const record = { ...scope, recordId };
  if (matching.length !== 1) return { ...record, reasons: ['AMBIGUOUS_ENVIRONMENTAL_SCOPE'] };
  const observation = matching[0]!;
  const { exposure, reasons } = observation;
  entries.set('operatingMode', [JSON.stringify(mode)]);
  entries.set('testKind', [JSON.stringify(test.id)]);
  if (/재시험|재수행|\bretest\b|\bsecond attempt\b/iu.test(wording))
    return { ...record, reasons: ['ENVIRONMENTAL_ATTEMPT_UNRESOLVED'] };
  if (!exposure) {
    const reason = reasons.includes('ATTEMPT_OR_EXCEPTION_UNRESOLVED')
      ? 'ENVIRONMENTAL_ATTEMPT_UNRESOLVED'
      : 'ENVIRONMENTAL_EXPOSURE_UNRESOLVED';
    return { ...record, reasons: [reason] };
  }
  const measurements = [...exposure.evidence.quote.matchAll(/(-?\d+(?:\.\d+)?)\s*°F\b/gu)];
  const minimum = measurements[0]?.[1];
  const maximum = measurements[1]?.[1] ?? minimum;
  if (minimum === undefined || maximum === undefined || measurements.length > 2)
    return { ...record, reasons: ['ENVIRONMENTAL_EXPOSURE_UNRESOLVED'] };
  entries.set('minimumTemperature', [minimum + ' ' + exposure.unit]);
  entries.set('maximumTemperature', [maximum + ' ' + exposure.unit]);
  return {
    ...record,
    reasons: [],
    measurementQuote: exposure.evidence.quote,
    ...(source !== 'EXCERPT'
      ? {
          locations: {
            scope: observation.scope.heading,
            test: observation.test,
            measurement: exposure.evidence,
            ...(exposure.pageBreak ? { pageBreak: exposure.pageBreak } : {}),
          },
        }
      : {}),
  };
}

type Report = NonNullable<ReturnType<typeof readSurferEnvironmentalObservation>>;
export function sameSurferEnvironmentalObservation(first: Report, second: Report) {
  const projection = ({ recordId, domain, entries, reasons, measurementQuote }: Report) => [
    recordId,
    domain,
    [...entries],
    reasons,
    measurementQuote ?? null,
  ];
  return JSON.stringify(projection(first)) === JSON.stringify(projection(second));
}
