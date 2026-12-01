export function environmentalLearningTexts(
  event: string,
  outcome: 'PASS' | 'FAIL' = 'PASS',
  value = -4,
  specimen = 'UNIT-2',
) {
  const identity = 'Execution ID: ' + event + '; Specimen: ' + specimen + '; Attempt: 1';
  const test = 'Low Temperature Test';
  const result =
    outcome === 'PASS'
      ? 'The EUT successfully completed the requirements of the '
      : 'The EUT failed to meet the requirements of the ';
  return {
    narrative: [
      identity,
      '4.6.1 Non-Operating Environmental Tests',
      test,
      'The chamber temperature was lowered to ' + value + '°F and allowed to stabilize.',
      result + test + '.',
    ].join('\n'),
    executionRecord: [
      'Environmental Test Execution Record',
      identity,
      'Test: ' + test,
      'Operating mode: NON_OPERATING',
      'Observed chamber temperature: ' + value + ' to ' + value + ' °F',
      'Reported result: ' + outcome,
    ].join('\n'),
  };
}
