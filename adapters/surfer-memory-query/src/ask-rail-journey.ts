import { unicodeLength } from '../../../packages/contracts/src/document-evidence.js';
import { type SurferAskPremiseGrounding } from '../../../packages/contracts/src/surfer-ask-memory.js';
import {
  surferDigest,
  type SurferObservation,
} from '../../../packages/contracts/src/surfer-learning.js';

import { namedRailPolicies, railDelayPolicy } from './rail-delay-policy.js';
import { policyQuestionSpan as span } from './dated-policy-evidence.js';

const months = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const dates = new RegExp(
  String.raw`(?<![0-9])(?:(?<iso>[0-9]{4}-[0-9]{2}-[0-9]{2})|(?<day>[0-9]{1,2})\s+(?<month>${months.join('|')})\s+(?<year>[0-9]{4})|(?<koYear>[0-9]{4})\s*년\s*(?<koMonth>[0-9]{1,2})\s*월\s*(?<koDay>[0-9]{1,2})\s*일)(?![0-9])`,
  'giu',
);
const ticketPattern =
  /\b(?<english>single|one-way|return|round-trip)\s+(?:ticket|fare)\b|(?<korean>편도|왕복)\s*(?:승차권|기차표|표|권)/giu;
const arrivalPattern =
  /\barrived(?: at [\p{L}\p{N}][\p{L}\p{N} '-]{0,60}?)?\s+(?<english>[0-9]+(?:[.,][0-9]+)?)\s+(?:minutes?|mins?)\s+late\b|(?<korean>[0-9]+(?:[.,][0-9]+)?)\s*분\s*(?:이나\s*)?(?:늦게\s*도착|지연되어\s*도착)|도착(?:이|은|가)\s*(?<after>[0-9]+(?:[.,][0-9]+)?)\s*분\s*(?:늦|지연)/giu;
const uncertain =
  /[`“”"\r\n]|(?:^|\s)'[^']+'(?=$|[\s,.?!])|\b(?:not|never|either|or|rather than|instead|reported|example|hypothetical|connections?|split tickets?|season tickets?|weekly|monthly|annual|other operator)\b|아니|않았|또는|가정|예시|환승|정기권|다른\s*운영사/iu;
const outsideJourneyDate =
  /\b(?:bought|purchased|booked|issued|claimed|filed)\s+(?:it\s+)?on\s*$|구매(?:한|일|는)?\s*$|예약(?:한|일)?\s*$|청구(?:한|일)?\s*$/iu;
const travel =
  /\b(?:arrived|travell?ed|journey|journeys|rode|took|train)\b|도착|여행|탔|탑승|이용/iu;

function normalDate(match: RegExpMatchArray) {
  const g = match.groups!;
  const [year, month, day] = g.iso
    ? g.iso.split('-').map(Number)
    : g.year
      ? [Number(g.year), months.indexOf(g.month!.toLowerCase()) + 1, Number(g.day)]
      : [Number(g.koYear), Number(g.koMonth), Number(g.koDay)];
  const normalized = [
    String(year),
    String(month).padStart(2, '0'),
    String(day).padStart(2, '0'),
  ].join('-');
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(normalized)) return null;
  const value = new Date(normalized + 'T00:00:00.000Z');
  return Number.isFinite(value.valueOf()) && value.toISOString().slice(0, 10) === normalized
    ? normalized
    : null;
}

/** Extract a single operator, ticket, travel date and destination delay from a bounded journey. */
export function groundSurferRailJourney(question: string, domain: string) {
  const policy = railDelayPolicy(domain);
  const named = namedRailPolicies(question);
  if (!policy || !named.length) return null;
  const { profile, ticket: ruleTicket } = policy;
  if (
    named.length === 1 &&
    named[0] === profile &&
    /^\s*delayMinutes\s*=/mu.test(question) &&
    /^\s*ticketInScope\s*=/mu.test(question)
  )
    return null;
  const label = profile.label;
  const features: Record<string, SurferObservation> = {};
  const reasons: string[] = [];
  const grounding: SurferAskPremiseGrounding & {
    journey: NonNullable<SurferAskPremiseGrounding['journey']>;
  } = {
    revision: profile.revision,
    questionDigest: surferDigest(question),
    bindings: [],
    journey: { date: null, policyCitationIndexes: [] },
  };
  if (named.length !== 1 || named[0] !== profile)
    return { features, reasons, grounding, matchesRule: false };
  if (
    unicodeLength(question) > 2048 ||
    uncertain.test(question) ||
    !profile.boarding.test(question)
  ) {
    reasons.push(`AMBIGUOUS_OR_UNSUPPORTED_${label}_JOURNEY`);
    return { features, reasons, grounding, matchesRule: true };
  }
  const tickets = [...question.matchAll(ticketPattern)];
  if (tickets.length === 1) {
    const ticket = tickets[0]!,
      scope = ticket.groups!.english?.toLowerCase() ?? ticket.groups!.korean;
    const kind =
      scope === 'single' || scope === 'one-way' || scope === '편도' ? 'single' : 'return';
    if (kind !== ruleTicket) return { features, reasons, grounding, matchesRule: false };
    const location = span(question, ticket.index!, ticket[0]);
    grounding.bindings.push({
      ...location,
      name: 'ticketInScope',
      syntax: 'JOURNEY',
      literal: location,
    });
    features.ticketInScope = { value: true };
  } else reasons.push(tickets.length ? `AMBIGUOUS_${label}_TICKET` : `MISSING_${label}_TICKET`);

  const arrivals = [...question.matchAll(arrivalPattern)];
  const arrival = arrivals.length === 1 ? arrivals[0] : undefined;
  const minutes = arrival?.groups?.english ?? arrival?.groups?.korean ?? arrival?.groups?.after;
  if (arrival && minutes && /^\d{1,4}$/u.test(minutes) && Number(minutes) <= 1440) {
    const at = arrival.index!;
    grounding.bindings.push({
      ...span(question, at, arrival[0]),
      name: 'delayMinutes',
      syntax: 'JOURNEY',
      literal: span(question, at + arrival[0].lastIndexOf(minutes), minutes),
    });
    features.delayMinutes = { value: Number(minutes) };
  } else
    reasons.push(
      arrivals.length > 1
        ? `AMBIGUOUS_${label}_ARRIVAL_DELAY`
        : `MISSING_OR_UNSUPPORTED_${label}_ARRIVAL_DELAY`,
    );

  const candidates = [...question.matchAll(dates)];
  if (candidates.length === 1) {
    const date = candidates[0]!,
      index = date.index!,
      isoDate = normalDate(date);
    const prefix = question
      .slice(0, index)
      .split(/[.!?;]/u)
      .at(-1)!;
    const suffix = question.slice(index + date[0].length).split(/[.!?;]/u)[0]!;
    if (isoDate && !outsideJourneyDate.test(prefix) && travel.test(prefix + ' ' + suffix))
      grounding.journey.date = { ...span(question, index, date[0]), isoDate };
  }
  if (!grounding.journey.date)
    reasons.push(
      candidates.length > 1
        ? `AMBIGUOUS_${label}_JOURNEY_DATE`
        : `MISSING_OR_UNSUPPORTED_${label}_JOURNEY_DATE`,
    );
  return { features, reasons, grounding, matchesRule: true };
}
