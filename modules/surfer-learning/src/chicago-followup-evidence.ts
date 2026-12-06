import { unicodeLength } from '../../../packages/contracts/src/document-evidence.js';

const correction =
  /\b(?:CORR(?:ECT|ECET)ED\s+ON[ -]SITE|WAS\s+CORRECTED|ELIMINATED\s+(?:THE\s+)?(?:LIVE\s+)?(?:PEST|RODENT|SMALL\s+FLY)\s+ACTIVITY\s+DURING\s+(?:THE\s+)?REINSPECTION)\b/iu;
const unfinished = /\b(?:NOT(?:\s+YET)?\s+CORRECTED|UNCORRECTED)\b/giu;
const currentVisit = /\b(?:UPON|AT)\s+(?:THE\s+)?REINSPECTION\s+(?:ON\b|DATED\b|[0-9])/giu;
const extension =
  /\bEXTENSION\s+(?:WAS\s+)?GRANTED\b|\b(?:INSTRUCTED\s+TO\s+(?:COMPLY|CORRECT)|MUST\s+CORRECT)\b[^\n.!?]{0,150}\bBY\s+(?:[0-9]{1,2}\/[0-9]{1,2}\/[0-9]{2,4}|[0-9]{4}-[0-9]{2}-[0-9]{2})\b/iu;
const rodent = /\b(?:(?:MOUSE|MICE|RAT|RODENT)\s+DROPPINGS|LIVE\s+(?:MOUSE|MICE|RAT|RODENT))\b/iu;
const preparation = /\b(?:KITCHEN(?:\s+FOOD)?\s+PREP(?:ARATION)?(?:\s+AREA)?|FOOD\s+PREP(?:ARATION)?\s+(?:AREA|ROOM|SURFACES?))\b/iu;
const recordedDisposition =
  /\b(?:FAILED INSPECTION|PASSED INSPECTION|PASS(?:ED)? WITH CONDITIONS|FAILED TO PASS|FAILURE OF INSPECTION|RESULTS?:\s*(?:FAIL|PASS))\b/iu;

type ObservationKind = 'ON_SITE_CORRECTION' | 'FOLLOWUP_DEADLINE' | 'RODENT_IN_PREPARATION';
type Observation = { kind: ObservationKind; code: number; start: number; end: number; quote: string };

/** Keep current-visit observations and subsequent deadlines tied to their own original passage. */
export function readChicagoFollowupEvidence(notes: string, initialId: string): Observation[] {
  let position = 0;
  const observed: Observation[] = [];
  for (const paragraph of notes.split(' | ')) {
    const begin = position;
    position += unicodeLength(paragraph) + 3;
    const code = Number(/^([1-9][0-9]?)\.\s/u.exec(paragraph)?.[1]);
    const comments = /\bComments:\s*([\s\S]*)$/iu.exec(paragraph);
    if (!Number.isSafeInteger(code) || !comments?.[1] || recordedDisposition.test(comments[1])) continue;
    const report = comments[1];
    const repeated = code >= 58 && code <= 60;
    const reportIds = [...new Set([...report.matchAll(/\b(?:INSPECTION\s+(?:REPORT\s*)?|REPORT\s*)#?\s*([0-9]{7})\b/giu)].map((match) => match[1]))];
    if (repeated && (reportIds.length !== 1 || reportIds[0] !== initialId)) continue;

    const current = [...report.matchAll(currentVisit)].at(-1);
    const commentBegin = comments.index + comments[0].length - report.length;
    const currentStart = current?.index ?? 0;
    const literal = report.slice(currentStart);

    const note = (kind: ObservationKind, start: number, quote: string) => {
      const offset = begin + unicodeLength(paragraph.slice(0, commentBegin + start));
      observed.push({ kind, code, start: offset, end: offset + unicodeLength(quote), quote });
    };
    const fixed = correction.test(literal.replace(unfinished, ''));
    if (fixed) note('ON_SITE_CORRECTION', currentStart, literal);
    if (!fixed && rodent.test(literal) && preparation.test(literal)) note('RODENT_IN_PREPARATION', currentStart, literal);
    const granted = extension.exec(report);
    if (granted) note('FOLLOWUP_DEADLINE', granted.index, granted[0]);
  }
  return observed;
}
