export function isSurferElevatorReinspectionQuestion(question: string) {
  const text = question.trim();
  return (
    /^(?:determine|check|assess) whether (?:the department|DOB) (?:must|needs to) reinspect (?:this|the) elevator(?: after (?:the )?repair)?[.?]?$/iu.test(
      text,
    ) ||
    /^does (?:the department|DOB) need to reinspect (?:this|the) elevator(?: after (?:the )?repair)?[.?]?$/iu.test(
      text,
    ) ||
    /^(?:이|해당)\s*승강기(?:는|에)\s*(?:수리\s*(?:후|뒤)\s*)?(?:건축국|DOB)(?:의)?\s*재검사(?:가)?\s*필요한가요[?]?$/iu.test(
      text,
    )
  );
}

export function isSurferObservationQuestion(question: string) {
  return (
    isSurferElevatorReinspectionQuestion(question) ||
    /(?:판정|판단|해당하|해당해|해당 여부|\bclassify\b|\bevaluate\b|\bwhether\b)/iu.test(question)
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
