export interface ClassificationResult {
  code: string;
  confidence: number;
  matchedKeywords: string[];
}

const RULES: Array<{ code: string; keywords: string[] }> = [
  { code: 'ENROLLMENT_PROOF', keywords: ['enrollment', 'enrolment', 'admission', 'student id'] },
  { code: 'TRANSCRIPT', keywords: ['transcript', 'grade', 'gpa', 'academic record', 'marks'] },
  { code: 'BONAFIDE', keywords: ['bonafide', 'bona fide', 'currently enrolled'] },
  { code: 'CHARACTER', keywords: ['character certificate', 'conduct certificate'] },
  { code: 'IDENTITY', keywords: ['identity card', 'student card', 'enrollment number'] },
  { code: 'LEAVE', keywords: ['leave application', 'absence', 'medical leave'] },
];

export function classifyDocument(text: string, title = ''): ClassificationResult {
  const haystack = `${title}\n${text}`.toLowerCase();
  let winner = { code: 'OTHER', keywords: [] as string[] };
  for (const rule of RULES) {
    const matches = rule.keywords.filter((keyword) => haystack.includes(keyword));
    if (matches.length > winner.keywords.length) winner = { code: rule.code, keywords: matches };
  }
  return {
    code: winner.code,
    confidence: winner.keywords.length ? Math.min(0.95, 0.45 + winner.keywords.length * 0.15) : 0.2,
    matchedKeywords: winner.keywords,
  };
}
