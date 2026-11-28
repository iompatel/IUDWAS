import request from 'supertest';
import PDFDocument from 'pdfkit';
import fs from 'fs';
import { createApp } from '../app';
import { seedDatabase } from '../db/seed';
import { drainAvailableJobs } from '../automation/engine/jobRunner';
import { enqueueAutomationJob } from '../automation/engine/jobQueue';
import { getDatabase } from '../db/database';

const app = createApp();
let studentToken = '';
let deptToken = '';
let facultyToken = '';
let otherStudentToken = '';
let eeAdminToken = '';
let documentId = '';
let requestId = '';
let facultyId = '';
let generatedId = '';
let verificationCode = '';

async function login(email: string): Promise<{ token: string; user: any }> {
  const response = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password@123' });
  expect(response.status).toBe(200);
  return { token: response.body.data.accessToken, user: response.body.data.user };
}

async function enrollmentProofPdf(): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ size: 'A4' });
    const chunks: Buffer[] = [];
    pdf.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
    pdf.fontSize(18).text('OFFICIAL ENROLLMENT PROOF');
    pdf.moveDown().fontSize(12).text('Student Name: Alex Rivera');
    pdf.text('Enrollment Number: STU-2026-0042');
    pdf.text('Academic Year: 2026-27');
    pdf.text('Currently enrolled in Bachelor of Technology in Computer Science.');
    pdf.end();
  });
}

beforeAll(async () => {
  seedDatabase();
  ({ token: studentToken } = await login('student.alex@iudwas.edu'));
  ({ token: deptToken } = await login('deptadmin.cs@iudwas.edu'));
  const facultyLogin = await login('faculty.smith@iudwas.edu');
  facultyToken = facultyLogin.token;
  facultyId = facultyLogin.user.user_id;
  ({ token: otherStudentToken } = await login('student.maria@iudwas.edu'));
  ({ token: eeAdminToken } = await login('deptadmin.ee@iudwas.edu'));
});

describe('Student Bonafide Certificate Automation', () => {
  it('uploads a real PDF and creates a durable intake job', async () => {
    const response = await request(app)
      .post('/api/v1/documents/upload')
      .set('Authorization', `Bearer ${studentToken}`)
      .field('title', 'Alex Rivera Enrollment Proof')
      .attach('file', await enrollmentProofPdf(), { filename: 'enrollment-proof.pdf', contentType: 'application/pdf' });
    expect(response.status).toBe(201);
    expect(response.body.data.verification_status).toBe('PENDING');
    expect(response.body.data.automation_job_id).toBeDefined();
    documentId = response.body.data.document_id;
  });

  it('submits a Bonafide request with separate request and job status', async () => {
    const types = await request(app).get('/api/v1/requests/types').set('Authorization', `Bearer ${studentToken}`);
    const bonafide = types.body.data.find((item: any) => item.code === 'BONAFIDE');
    expect(bonafide).toBeDefined();
    const response = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        document_type_id: bonafide.type_id,
        title: 'Bonafide Certificate for Scholarship',
        purpose: 'Required for a university scholarship application.',
        priority: 'NORMAL',
        document_ids: [documentId],
      });
    expect(response.status).toBe(201);
    expect(response.body.data.status).toBe('SUBMITTED');
    requestId = response.body.data.request_id;
    const queued = getDatabase().prepare('SELECT COUNT(*) AS count FROM automation_jobs WHERE request_id = ?').get(requestId) as any;
    expect(queued.count).toBeGreaterThan(0);
  });

  it('runs real PDF extraction and automated field comparison in the worker', async () => {
    const processed = await drainAvailableJobs(25);
    expect(processed).toBeGreaterThan(0);
    const response = await request(app).get(`/api/v1/requests/${requestId}`).set('Authorization', `Bearer ${studentToken}`);
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('PENDING_DEPT_REVIEW');
    expect(response.body.data.documents[0].verification_status).toBe('VALIDATED');
    const stored = getDatabase().prepare('SELECT file_hash, ocr_text FROM documents WHERE document_id = ?').get(documentId) as any;
    expect(stored.file_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.ocr_text).toContain('Alex Rivera');
  });

  it('prevents cross-student and cross-department access', async () => {
    const studentAccess = await request(app).get(`/api/v1/requests/${requestId}`).set('Authorization', `Bearer ${otherStudentToken}`);
    expect(studentAccess.status).toBe(403);
    const departmentAccess = await request(app)
      .post(`/api/v1/workflows/${requestId}/verify`)
      .set('Authorization', `Bearer ${eeAdminToken}`)
      .send({ remarks: 'Invalid cross-department attempt', faculty_user_id: facultyId });
    expect(departmentAccess.status).toBe(400);
  });

  it('requires and records human department verification', async () => {
    const response = await request(app)
      .post(`/api/v1/workflows/${requestId}/verify`)
      .set('Authorization', `Bearer ${deptToken}`)
      .send({ remarks: 'Enrollment proof inspected against the student record.', faculty_user_id: facultyId });
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('PENDING_APPROVAL');
    expect(response.body.data.steps[0].decision).toBe('APPROVED');
  });

  it('requires assigned faculty approval and queues certificate generation', async () => {
    const response = await request(app)
      .post(`/api/v1/workflows/${requestId}/approve`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ remarks: 'Approved after reviewing the verified enrollment record.' });
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('APPROVED');
    const certificateJob = getDatabase().prepare(`
      SELECT j.job_id FROM automation_jobs j JOIN automation_bots b ON b.bot_id = j.bot_id
      WHERE j.request_id = ? AND b.bot_type = 'CERTIFICATE_GENERATION'
    `).get(requestId);
    expect(certificateJob).toBeDefined();
  });

  it('generates a real PDF certificate and QR verification record', async () => {
    await drainAvailableJobs(25);
    const response = await request(app).get(`/api/v1/requests/${requestId}`).set('Authorization', `Bearer ${studentToken}`);
    expect(response.body.data.status).toBe('READY');
    generatedId = response.body.data.generated_id;
    verificationCode = response.body.data.verification_code;
    expect(generatedId).toBeDefined();
    const generated = getDatabase().prepare('SELECT file_path, document_number FROM generated_documents WHERE generated_id = ?').get(generatedId) as any;
    expect(fs.existsSync(generated.file_path)).toBe(true);
    expect(fs.readFileSync(generated.file_path).subarray(0, 5).toString()).toBe('%PDF-');

    const verify = await request(app).get(`/api/v1/certificates/verify/${verificationCode}`);
    expect(verify.status).toBe(200);
    expect(verify.body.data.valid).toBe(true);
    expect(verify.body.data.recipient_name).toBe('Alex Rivera');

    const htmlView = await request(app)
      .get(`/api/v1/certificates/verify/${verificationCode}`)
      .set('Accept', 'text/html');
    expect(htmlView.status).toBe(200);
    expect(htmlView.headers['content-type']).toContain('text/html');
    expect(htmlView.text).toContain('Certificate Verified');
    expect(htmlView.text).toContain('Alex Rivera');

    const invalidView = await request(app)
      .get(`/api/v1/certificates/verify/${'0'.repeat(48)}`)
      .set('Accept', 'text/html');
    expect(invalidView.status).toBe(404);
    expect(invalidView.text).toContain('Certificate Not Verified');
  });

  it('downloads only through authenticated ownership-checked API', async () => {
    const denied = await request(app).get(`/api/v1/certificates/${generatedId}/download`);
    expect(denied.status).toBe(401);
    const response = await request(app).get(`/api/v1/certificates/${generatedId}/download`).set('Authorization', `Bearer ${studentToken}`);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/pdf');
  });

  it('prevents duplicate automation jobs using idempotency keys', () => {
    const key = `test-idempotency:${requestId}`;
    const first = enqueueAutomationJob({ botType: 'ARCHIVE', requestId, idempotencyKey: key });
    const second = enqueueAutomationJob({ botType: 'ARCHIVE', requestId, idempotencyKey: key });
    expect(first).toBe(second);
    const count = (getDatabase().prepare('SELECT COUNT(*) AS count FROM automation_jobs WHERE idempotency_key = ?').get(key) as any).count;
    expect(count).toBe(1);
  });

  it('keeps student vault documents private to their owner', async () => {
    const list = await request(app)
      .get('/api/v1/documents?limit=100')
      .set('Authorization', `Bearer ${otherStudentToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.some((document: any) => document.document_id === documentId)).toBe(false);

    const direct = await request(app)
      .get(`/api/v1/documents/${documentId}`)
      .set('Authorization', `Bearer ${otherStudentToken}`);
    expect(direct.status).toBe(403);
  });

  it('blocks AI endpoints from reading a document the user cannot access', async () => {
    const ocr = await request(app)
      .post('/api/v1/ai/ocr')
      .set('Authorization', `Bearer ${otherStudentToken}`)
      .send({ document_id: documentId });
    expect(ocr.status).toBe(403);

    const summarize = await request(app)
      .post('/api/v1/ai/summarize')
      .set('Authorization', `Bearer ${otherStudentToken}`)
      .send({ document_id: documentId });
    expect(summarize.status).toBe(403);

    const extract = await request(app)
      .post('/api/v1/ai/extract-fields')
      .set('Authorization', `Bearer ${otherStudentToken}`)
      .send({ document_id: documentId });
    expect(extract.status).toBe(403);

    const search = await request(app)
      .get('/api/v1/ai/search?q=enrollment')
      .set('Authorization', `Bearer ${otherStudentToken}`);
    expect(search.status).toBe(200);
    expect(search.body.data.some((document: any) => document.document_id === documentId)).toBe(false);

    const chat = await request(app)
      .post('/api/v1/ai/chatbot')
      .set('Authorization', `Bearer ${otherStudentToken}`)
      .send({ message: 'summarize this document', document_context_id: documentId });
    expect(chat.status).toBe(200);
    expect(chat.body.data.reply).not.toContain('Alex Rivera Enrollment Proof');
  });
});

describe('Document-free request lifecycle', () => {
  let noDocumentTypeId = '';
  let noDocumentRequestId = '';
  let noDocumentResubmitId = '';

  beforeAll(() => {
    const db = getDatabase();
    noDocumentTypeId = '11111111-1111-4111-8111-111111111111';
    db.prepare(`
      INSERT INTO document_types (type_id, name, code, description, requires_approval, requires_document, sla_days)
      VALUES (?, 'No Document Test Service', 'NO_DOC_TEST', 'Service that does not require an attachment.', 1, 0, 3)
    `).run(noDocumentTypeId);
  });

  it('routes a request without attachments straight to human department review', async () => {
    const created = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        document_type_id: noDocumentTypeId,
        title: 'No Attachment Service Request',
        purpose: 'This service does not require supporting documents.',
        priority: 'NORMAL',
        document_ids: [],
      });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('SUBMITTED');
    expect(created.body.data.requires_document).toBe(false);
    noDocumentRequestId = created.body.data.request_id;

    await drainAvailableJobs(10);
    const loaded = await request(app)
      .get(`/api/v1/requests/${noDocumentRequestId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(loaded.status).toBe(200);
    expect(loaded.body.data.status).toBe('PENDING_DEPT_REVIEW');
    expect(loaded.body.data.documents).toHaveLength(0);
    expect(loaded.body.data.history.some((entry: any) => entry.action === 'AUTOMATED_VALIDATION_SKIPPED')).toBe(true);
  });

  it('allows department verification and faculty approval without attachments', async () => {
    const verified = await request(app)
      .post(`/api/v1/workflows/${noDocumentRequestId}/verify`)
      .set('Authorization', `Bearer ${deptToken}`)
      .send({ remarks: 'No attachment is required for this service.', faculty_user_id: facultyId });
    expect(verified.status).toBe(200);
    expect(verified.body.data.status).toBe('PENDING_APPROVAL');

    const approved = await request(app)
      .post(`/api/v1/workflows/${noDocumentRequestId}/approve`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ remarks: 'Approved after human review of the request details.' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('APPROVED');

    await drainAvailableJobs(10);
    const ready = await request(app)
      .get(`/api/v1/requests/${noDocumentRequestId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(ready.body.data.status).toBe('READY');
    expect(ready.body.data.generated_id).toBeDefined();
  });

  it('allows a rejected document-free request to be resubmitted without attachments', async () => {
    const created = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        document_type_id: noDocumentTypeId,
        title: 'No Attachment Resubmission Test',
        purpose: 'Verifies the correction path without supporting documents.',
        priority: 'NORMAL',
        document_ids: [],
      });
    expect(created.status).toBe(201);
    noDocumentResubmitId = created.body.data.request_id;
    await drainAvailableJobs(10);

    const rejected = await request(app)
      .post(`/api/v1/workflows/${noDocumentResubmitId}/reject`)
      .set('Authorization', `Bearer ${deptToken}`)
      .send({ remarks: 'Please clarify the purpose before resubmission.' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe('REJECTED');

    const resubmitted = await request(app)
      .post(`/api/v1/requests/${noDocumentResubmitId}/resubmit`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ document_ids: [], remarks: 'Purpose clarified for human review.' });
    expect(resubmitted.status).toBe(200);
    expect(resubmitted.body.data.status).toBe('SUBMITTED');

    await drainAvailableJobs(10);
    const reloaded = await request(app)
      .get(`/api/v1/requests/${noDocumentResubmitId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(reloaded.body.data.status).toBe('PENDING_DEPT_REVIEW');
  });
});
