export function isSurferObservationQuestion(question: string) {
  return /(?:판정|판단|해당하|해당해|해당 여부|\bclassify\b|\bevaluate\b|\bwhether\b)/iu.test(
    question,
  );
}

export const SURFER_ENVIRONMENT_EXPOSURE_DOMAIN = 'environment.temperature.exposure';
export const MAX_SURFER_ENVIRONMENT_PDF_TEXT = 512_000;

export function isSurferEnvironmentalObservationQuestion(question: string) {
  return (
    isSurferObservationQuestion(question) &&
    /(?:등록(?:된)?\s+온도\s+규칙|\bregistered temperature rule\b)/iu.test(question)
  );
}

export function isSurferEnvironmentalObservationSource(text: string) {
  return (
    text.length <= 4096 &&
    /^\s*\d+(?:\.\d+)+ (?:Non-Operating|Operating) Environmental Tests\b/imu.test(text)
  );
}
