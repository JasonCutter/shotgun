import { SURFER_GATE_ARRIVAL_DOMAIN } from '../../../modules/surfer-learning/src/gate-arrival-records.js';
import type { SurferAskRule } from '../../../packages/contracts/src/surfer-ask-memory.js';
import { SURFER_ELEVATOR_MAINTENANCE_DOMAIN } from '../../../modules/surfer-learning/src/elevator-maintenance-records.js';
import { SURFER_ENVIRONMENT_EXPOSURE_DOMAIN } from '../../../packages/contracts/src/surfer-ask-observation.js';

const outcomes = {
  TRUE: '해당',
  FALSE: '비해당',
  UNKNOWN: '판단 보류',
};

const environmentLabels = new Map<string, string>([
  ['minimumTemperature', '챔버 최저 온도'],
  ['maximumTemperature', '챔버 최고 온도'],
  ['operatingMode', '운전 상태'],
  ['testKind', '시험 종류'],
  ['NON_OPERATING', '비가동'],
  ['OPERATING', '가동'],
  ['low-temperature', '저온 시험'],
  ['high-temperature', '고온 시험'],
  ['temperature-power-variation', '온도·전원 변동 시험'],
]);

function formatObservationFacts(rule: SurferAskRule) {
  const environmental = rule.domain === SURFER_ENVIRONMENT_EXPOSURE_DOMAIN;
  return rule.premises.map(({ name, value, unit }) => {
    const text = String(value);
    if (rule.domain === SURFER_ELEVATOR_MAINTENANCE_DOMAIN) {
      if (name === 'serviceStopped') return value ? '운행 중지 기록 있음' : '계속 운행';
      if (name === 'departmentOrder')
        return value === 1 ? '건축국 운행 중지 명령 있음' : '건축국 운행 중지 명령 없음';
      if (name === 'accessDenied') return value === 1 ? '검사 접근 거부' : '검사 접근 확인';
    }
    if (environmental) {
      const label = environmentLabels.get(name) ?? name;
      const display = environmentLabels.get(text) ?? text;
      return label + ' ' + display + (unit === 'degF' ? '°F' : unit === null ? '' : ' ' + unit);
    }
    return name + '=' + text + (unit === null ? '' : ' ' + unit);
  });
}

function describeReason(reason: string) {
  const [kind, field] = reason.split(':', 2);
  switch (kind) {
    case 'AMBIGUOUS_SOURCE_OBSERVATION':
      return '선택 범위에 서로 구분해야 할 관측 기록이 여러 건 있습니다.';
    case 'REQUESTED_SOURCE_OBSERVATION_MISSING':
      return '선택한 원문에서 질문에 지정한 기록을 찾지 못했습니다.';
    case 'INSUFFICIENT_GATE_ARRIVAL_OBSERVATIONS':
      return '완료된 목적지 도착과 운항 소요시간을 원문에서 함께 확인해야 합니다.';
    case 'ENVIRONMENTAL_SCOPE_NOT_SPECIFIED':
      return '가동 상태와 시험 종류를 각각 하나씩 지정해야 합니다.';
    case 'ENVIRONMENTAL_QUESTION_CONDITIONS_UNRESOLVED':
      return '질문의 추가 조건과 등록된 온도 규칙이 같은 기준인지 확인하지 못했습니다.';
    case 'ENVIRONMENTAL_SCOPE_NOT_FOUND':
      return '선택한 보고서에서 요청한 가동 상태와 시험 종류의 조합을 확인하지 못했습니다.';
    case 'AMBIGUOUS_ENVIRONMENTAL_SCOPE':
      return '한 보고서에 같은 가동 상태와 시험 종류의 기록이 여러 건 있습니다.';
    case 'ENVIRONMENTAL_ATTEMPT_UNRESOLVED':
      return '어느 시험 시도의 챔버 온도인지 확인하지 못했습니다.';
    case 'ENVIRONMENTAL_EXPOSURE_UNRESOLVED':
      return '이 시험의 챔버 온도를 한 가지 근거로 확인하지 못했습니다.';
    case 'PDF_ENVIRONMENTAL_SCOPE_UNRESOLVED':
      return 'PDF 전체에서 확인한 시험 범위와 인용 문단을 연결하지 못했습니다.';
    case 'CONFLICTING_SOURCE_PREMISE':
      return `${field} 값이 한 기록 안에서 여러 번 제시되었습니다.`;
    case 'MISSING_SOURCE_PREMISE':
    case 'MISSING_PREMISE':
      return `필요한 ${field} 값이 확인되지 않았습니다.`;
    case 'SOURCE_PREMISE_TYPE_OR_UNIT_MISMATCH':
    case 'TYPE_OR_UNIT_MISMATCH':
      return `${field} 값의 유형이나 단위가 등록된 규칙과 일치하지 않습니다.`;
    case 'UNOBSERVED_VALUE':
    case 'OUT_OF_OBSERVED_RANGE':
      return field === 'scenario'
        ? '기록의 적용 조건이 검증 범위를 벗어납니다.'
        : `${field} 값이 검증된 관측 범위에 포함되지 않습니다.`;
    default:
      return '등록된 규칙의 적용 조건을 확인하지 못했습니다.';
  }
}

export function sourceObservationAnswerFor(
  rules: readonly SurferAskRule[],
  citationRefFor: (evidenceId: string) => string,
) {
  const citationRefs = new Set<string>();
  const lines = rules.flatMap((rule) => {
    if (!rule.sourceObservation) return [];
    const { records } = rule.sourceObservation;
    const refs = new Set(
      records
        .flatMap(
          ({ evidenceId, pdf }) =>
            pdf?.paginationEvidenceIds ??
            (pdf?.continuationEvidenceIds?.length
              ? [
                  evidenceId,
                  ...(pdf.measurementEvidenceId
                    ? [pdf.measurementEvidenceId]
                    : pdf.continuationEvidenceIds),
                ]
              : [pdf?.measurementEvidenceId ?? evidenceId]),
        )
        .map(citationRefFor),
    );
    const elevator = rule.domain === SURFER_ELEVATOR_MAINTENANCE_DOMAIN;
    const gateArrival = rule.domain === SURFER_GATE_ARRIVAL_DOMAIN;
    if (elevator) for (const { evidenceId } of rule.citations) refs.add(citationRefFor(evidenceId));
    refs.forEach((ref) => citationRefs.add(ref));
    const recordIds = [...new Set(records.map(({ recordId }) => recordId))].join(', ');
    const reasons = [...new Set(rule.reasons.map(describeReason))];
    const facts = formatObservationFacts(rule);
    const elevatorOutcome = {
      TRUE: '건축국 재검사 대상입니다',
      FALSE: '건축국 재검사 대상에 해당하지 않습니다',
      UNKNOWN: '건축국 재검사 대상인지 판단을 보류합니다',
    };
    const gateOutcome = {
      TRUE: '게이트 도착 지연에 해당합니다',
      FALSE: '게이트 도착 지연 기준 미만입니다',
      UNKNOWN: '게이트 도착 지연 판정을 보류합니다',
    };
    return [
      elevator
        ? `작업 기록 ${recordIds}의 경우, 이 규칙에 따라 ${elevatorOutcome[rule.outcome]}. (${[...refs].join(', ')})`
        : gateArrival
          ? `운항 기록 ${recordIds}의 경우, ${gateOutcome[rule.outcome]}. (${[...refs].join(', ')})`
          : `관측 기록 ${recordIds}의 규칙 판정은 ${outcomes[rule.outcome]}입니다. (${[...refs].join(', ')})`,
      ...(!elevator ? [`적용한 규칙의 영역은 ${rule.domain}입니다.`] : []),
      ...reasons,
      ...(facts.length ? [`원문에서 확인한 조건과 값은 ${facts.join(', ')}입니다.`] : []),
    ].join(' ');
  });
  return lines.length
    ? {
        answer: lines.join('\n\n'),
        citations: [...citationRefs].map((citationRef) => ({ citationRef })),
      }
    : undefined;
}
