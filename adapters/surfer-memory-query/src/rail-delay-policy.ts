import type {
  SurferAskPremiseGrounding,
  SurferAskRule,
} from '../../../packages/contracts/src/surfer-ask-memory.js';
import { matchDatedPolicyEdition } from './dated-policy-evidence.js';

const effective = '2019-04-01';

const profiles = {
  gwr: {
    operator: /\b(?:GWR|Great Western Railway)\b|그레이트\s*웨스턴\s*철도/iu,
    boarding:
      /\b(?:(?:took|rode|boarded|travell?ed\s+(?:with|on|by))\s+(?:a\s+|the\s+)?(?:GWR|Great Western Railway)|(?:GWR|Great Western Railway)\s+(?:train|service))\b|(?:GWR|그레이트\s*웨스턴\s*철도)\s*(?:의\s*)?(?:열차|기차|편도|왕복)[^.!?;]{0,120}(?:탔|탑승|여행|이용|도착)/iu,
    label: 'GWR',
    revision: 'surfer.ask-gwr-journey.v1',
    editions: [
      {
        start: '2019-03-12',
        end: '2019-03-31',
        quotes: [
          'services need to be delayed by at least 30 minutes on Great Western Railway services for compensation to be paid',
        ],
      },
      {
        start: effective,
        end: '2019-04-03',
        quotes: [
          'Since Monday 1 April 2019, Greater Anglia and Greater Western Railway customers have been able to apply for Delay Repay 15',
          '15 to 29 minutes',
        ],
      },
    ],
  },
  'greater-anglia': {
    operator: /\bGreater Anglia\b|그레이터\s*앵글리아/iu,
    boarding:
      /\b(?:(?:took|rode|boarded|travell?ed\s+(?:with|on|by))\s+(?:a\s+|the\s+)?Greater Anglia|Greater Anglia\s+(?:train|service))\b|(?:Greater Anglia|그레이터\s*앵글리아)\s*(?:의\s*)?(?:열차|기차|편도|왕복)[^.!?;]{0,120}(?:탔|탑승|여행|이용|도착)/iu,
    label: 'RAIL',
    revision: 'surfer.ask-rail-journey.v1',
    editions: [
      {
        start: '2019-01-30',
        end: '2019-03-31',
        quotes: ['Greater Anglia currently offers Delay Repay 30.'],
      },
      {
        start: effective,
        end: '2019-04-24',
        quotes: [
          'Greater Anglia to help us launch Delay Repay 15.',
          'From now on, customers delayed for 15 minutes and over will be able to claim compensation.',
        ],
      },
    ],
  },
} as const;

export function railDelayPolicy(domain: string) {
  const match = /^(gwr|greater-anglia)\.delay-repay\.(single|return)$/u.exec(domain);
  if (!match) return null;
  return {
    profile: profiles[match[1] as keyof typeof profiles],
    ticket: match[2] as 'single' | 'return',
  };
}

export function namedRailPolicies(question: string) {
  return Object.values(profiles).filter(({ operator }) => operator.test(question));
}

export function railPolicyEdition(
  domain: string,
  date: NonNullable<SurferAskPremiseGrounding['journey']>['date'],
  citations: SurferAskRule['citations'],
) {
  const policy = railDelayPolicy(domain);
  const edition = matchDatedPolicyEdition(
    policy?.profile.editions ?? [],
    date?.isoDate ?? null,
    citations,
  );
  if (edition === 'UNVERIFIED')
    return {
      outsideDate: false,
      reasons: [`${policy?.profile.label ?? 'RAIL'}_POLICY_EDITION_UNVERIFIED`],
    };
  const outsideDate = edition === 'OUTSIDE_DATE';
  return {
    outsideDate,
    reasons: outsideDate ? [`${policy!.profile.label}_POLICY_EDITION_OUTSIDE_JOURNEY_DATE`] : [],
  };
}
