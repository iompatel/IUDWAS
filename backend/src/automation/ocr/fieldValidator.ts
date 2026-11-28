export interface ExtractedStudentFields {
  enrollmentNumber: string | null;
  emails: string[];
  names: string[];
}

export interface StudentValidationResult {
  valid: boolean;
  confidence: number;
  fields: ExtractedStudentFields;
  checks: Array<{ field: string; status: 'MATCH' | 'MISMATCH' | 'MISSING'; expected?: string; actual?: string }>;
}

export function extractStudentFields(text: string): ExtractedStudentFields {
  const enrollmentMatch = text.match(/\b(?:STU|ENR|REG)(?:[-\s]?\d{2,12}){1,3}\b/i);
  const emails = [...text.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((m) => m[0]);
  const names = [...text.matchAll(/(?:student\s*(?:name)?|name)\s*[:\-]\s*([A-Za-z][A-Za-z .'-]{2,80})/gi)]
    .map((m) => m[1].trim().split(/\r?\n/)[0]);
  return { enrollmentNumber: enrollmentMatch?.[0].replace(/\s/g, '-').toUpperCase() || null, emails, names };
}

const normalize = (value: string | null | undefined) =>
  String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Automated field comparison; the configured approval policy decides the next step. */
export function validateStudentDocument(
  text: string,
  student: { full_name: string; email: string; enrollment_number: string }
): StudentValidationResult {
  const fields = extractStudentFields(text);
  const normalizedText = normalize(text);
  const checks: StudentValidationResult['checks'] = [];

  const enrollmentMatches = fields.enrollmentNumber
    ? normalize(fields.enrollmentNumber) === normalize(student.enrollment_number)
    : normalizedText.includes(normalize(student.enrollment_number));
  checks.push({
    field: 'enrollment_number',
    status: enrollmentMatches ? 'MATCH' : fields.enrollmentNumber ? 'MISMATCH' : 'MISSING',
    expected: student.enrollment_number,
    actual: fields.enrollmentNumber || undefined,
  });

  const nameMatches = normalizedText.includes(normalize(student.full_name));
  checks.push({
    field: 'student_name',
    status: nameMatches ? 'MATCH' : fields.names.length ? 'MISMATCH' : 'MISSING',
    expected: student.full_name,
    actual: fields.names[0],
  });

  const matched = checks.filter((check) => check.status === 'MATCH').length;
  const confidence = matched / checks.length;
  return { valid: checks.every((check) => check.status === 'MATCH'), confidence, fields, checks };
}
