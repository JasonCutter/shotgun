import {
  isSurferFarPdfRevision,
  SURFER_FAR_PDF_REVISIONS,
  type SurferAskSectionPolicy,
} from '../../../packages/contracts/src/surfer-ask-policy.js';
import { readFarMicroPurchaseQuestion } from '../../surfer-memory-query/src/far-micro-purchase.js';

export function farPdfAnswer(
  question: string,
  policies: readonly SurferAskSectionPolicy[],
  reference: (id: string) => string,
) {
  const parsed = readFarMicroPurchaseQuestion(question);
  const documents = policies.filter((item) => isSurferFarPdfRevision(item.revision));
  if (!parsed.matchesRule || !documents.length) return null;
  const korean = /\p{Script=Hangul}/u.test(question);
  const date = parsed.observation?.date.isoDate;
  const eligible = documents.filter(({ revision }) => {
    if (!isSurferFarPdfRevision(revision) || !date) return false;
    const edition = SURFER_FAR_PDF_REVISIONS[revision];
    return date >= edition.start && date <= edition.end;
  });
  if (eligible.length !== 1 || !parsed.observation) {
    return {
      answer: korean
        ? '선택한 판본과 질문의 적용 조건을 대조해 기본 한도 판정을 보류했습니다.'
        : 'The selected edition and the stated conditions do not establish a single applicable threshold.',
      citations: documents.map(({ evidenceId }) => ({ citationRef: reference(evidenceId) })),
    };
  }
  const document = eligible[0]!;
  const threshold = /\$([\d,]+)/u.exec(document.candidates[0]!.clause.quote)?.[1];
  if (!threshold) return null;
  const limitCents = Number(threshold.replaceAll(',', '')) * 100;
  const amountCents = Math.round(parsed.observation.value * 100);
  const format = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const [amount, limit] = [amountCents, limitCents].map((cents) => format.format(cents / 100));
  const within = amountCents <= limitCents;
  const citationRef = reference(document.evidenceId);
  const comparison = korean
    ? `${date} 기준 총액 USD ${amount}의 FAR 2.101 기본 한도는 USD ${limit}입니다. 한도 ${within ? '이내입니다' : '초과입니다'} (${citationRef}).`
    : `As of ${date}, the aggregate amount of USD ${amount} ${within ? 'is within' : 'exceeds'} the FAR 2.101 default threshold of USD ${limit} (${citationRef}).`;
  return { answer: comparison, citations: [{ citationRef }] };
}
