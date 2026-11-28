import request from 'supertest';
import PDFDocument from 'pdfkit';
import { v4 as uuidv4 } from 'uuid';
import { createApp } from '../app';
import { seedDatabase } from '../db/seed';
import { getDatabase } from '../db/database';
import { drainAvailableJobs } from '../automation/engine/jobRunner';
import { enqueueAutomationJob } from '../automation/engine/jobQueue';
import { runMaintenanceTick } from '../automation/engine/jobScheduler';
import { getWorkerHeartbeat, recordWorkerHeartbeat } from '../automation/engine/workerHeartbeat';
import { config } from '../config';

const app = createApp();

let studentToken = '';
let deptToken = '';
let facultyToken = '';
let adminToken = '';
let facultyId = '';
let noDocumentTypeId = '';
let multiDocumentRequestId = '';

function makePdf(lines: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ size: 'A4' });
    const chunks: Buffer[] = [];
    pdf.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
    pdf.fontSize(18).text('OFFICIAL UNIVERSITY RECORD');
    pdf.moveDown().fontSize(12);
    for (const line of lines) pdf.text(line);
    pdf.end();
  });
}

async function login(email: string): Promise<{ token: string; user: any }> {
  const response = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password@123' });
  expect(response.status).toBe(200);
  return { token: response.body.data.accessToken, user: response.body.data.user };
}

async function uploadDocument(token: string, title: string): Promise<string> {
  const response = await request(app)
    .post('/api/v1/documents/upload')
    .set('Authorization', `Bearer ${token}`)
    .field('title', title)
    .attach('file', await makePdf([
      'Student Name: Alex Rivera',
      'Enrollment Number: STU-2026-0042',
      'Academic Year: 2026-27',
      'Currently enrolled in Bachelor of Technology in Computer Science.',
    ]), { filename: `${uuidv4()}.pdf`, contentType: 'application/pdf' });
  expect(response.status).toBe(201);
  return response.body.data.document_id;
}

async function createRequest(token: string, documentTypeId: string, documentIds: string[]): Promise<string> {
  const response = await request(app)
    .post('/api/v1/requests')
    .set('Authorization', `Bearer ${token}`)
    .send({
      document_type_id: documentTypeId,
      title: 'Automation resilience verification',
      purpose: 'Exercises the unattended workflow engine end to end.',
      priority: 'NORMAL',
      document_ids: documentIds,
    });
  expect(response.status).toBe(201);
  return response.body.data.request_id;
}

async function verifyAndApprove(requestId: string): Promise<void> {
  const verified = await request(app)
    .post(`/api/v1/workflows/${requestId}/verify`)
    .set('Authorization', `Bearer ${deptToken}`)
    .send({ remarks: 'Department verification completed during automation test.', faculty_user_id: facultyId });
  expect(verified.status).toBe(200);

  const approved = await request(app)
    .post(`/api/v1/workflows/${requestId}/approve`)
    .set('Authorization', `Bearer ${facultyToken}`)
    .send({ remarks: 'Faculty approval completed during automation test.' });
  expect(approved.status).toBe(200);
}

beforeAll(async () => {
  seedDatabase();
  ({ token: studentToken } = await login('student.alex@iudwas.edu'));
  ({ token: deptToken } = await login('deptadmin.cs@iudwas.edu'));
  const faculty = await login('faculty.smith@iudwas.edu');
  facultyToken = faculty.token;
  facultyId = faculty.user.user_id;
  ({ token: adminToken } = await login('admin@iudwas.edu'));

  noDocumentTypeId = uuidv4();
  getDatabase().prepare(`
    INSERT INTO document_types (type_id, name, code, description, requires_approval, requires_document, sla_days)
    VALUES (?, 'Automation No-Document Service', 'AUTO_NO_DOC', 'Used by automation resilience tests.', 1, 0, 3)
  `).run(noDocumentTypeId);
});

describe('Automation resilience', () => {
  it('waits for every attachment before running field comparison', async () => {
    const firstDocument = await uploadDocument(studentToken, 'Enrollment proof one');
    const secondDocument = await uploadDocument(studentToken, 'Enrollment proof two');
    const types = await request(app).get('/api/v1/requests/types').set('Authorization', `Bearer ${studentToken}`);
    const bonafide = types.body.data.find((item: any) => item.code === 'BONAFIDE');
    expect(bonafide).toBeDefined();

    multiDocumentRequestId = await createRequest(studentToken, bonafide.type_id, [firstDocument, secondDocument]);
    await drainAvailableJobs(80);

    const loaded = await request(app)
      .get(`/api/v1/requests/${multiDocumentRequestId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(loaded.status).toBe(200);
    expect(loaded.body.data.status).toBe('PENDING_DEPT_REVIEW');
    expect(loaded.body.data.documents).toHaveLength(2);
    expect(loaded.body.data.documents.every((document: any) => document.verification_status === 'VALIDATED')).toBe(true);

    const passedHistory = loaded.body.data.history.filter((entry: any) => entry.action === 'AUTOMATED_VALIDATION_PASSED');
    expect(passedHistory).toHaveLength(1);

    const verificationJobs = getDatabase().prepare(`
      SELECT COUNT(*) AS count FROM automation_jobs j JOIN automation_bots b ON b.bot_id = j.bot_id
      WHERE j.request_id = ? AND b.bot_type = 'DOCUMENT_VERIFICATION'
    `).get(multiDocumentRequestId) as any;
    expect(verificationJobs.count).toBe(1);
  });

  it('marks an exhausted job FAILED and lets an administrator retry it after the cause is fixed', async () => {
    const jobId = enqueueAutomationJob({
      botType: 'ARCHIVE',
      requestId: multiDocumentRequestId,
      idempotencyKey: `archive:retry-test:${multiDocumentRequestId}`,
      maxAttempts: 1,
      priority: 9,
    });

    await drainAvailableJobs(5);
    const failed = getDatabase().prepare('SELECT status, attempts, last_error FROM automation_jobs WHERE job_id = ?').get(jobId) as any;
    expect(failed.status).toBe('FAILED');
    expect(failed.attempts).toBe(1);
    expect(failed.last_error).toContain('Only completed requests can be archived');

    const stillPending = getDatabase().prepare('SELECT status FROM document_requests WHERE request_id = ?').get(multiDocumentRequestId) as any;
    expect(stillPending.status).toBe('PENDING_DEPT_REVIEW');

    await verifyAndApprove(multiDocumentRequestId);
    await drainAvailableJobs(40);
    const ready = getDatabase().prepare('SELECT status FROM document_requests WHERE request_id = ?').get(multiDocumentRequestId) as any;
    expect(ready.status).toBe('READY');

    const retried = await request(app)
      .post(`/api/v1/automation/jobs/${jobId}/retry`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(retried.status).toBe(200);
    expect(retried.body.data.status).toBe('RETRYING');

    await drainAvailableJobs(10);
    const archived = getDatabase().prepare('SELECT status FROM document_requests WHERE request_id = ?').get(multiDocumentRequestId) as any;
    expect(archived.status).toBe('CLOSED');
  });

  it('recovers an orphaned request that is stuck in VALIDATING', async () => {
    const previousEnabled = config.autoApprovalEnabled;
    config.autoApprovalEnabled = false;
    try {
      const requestId = await createRequest(studentToken, noDocumentTypeId, []);
      const db = getDatabase();
      db.prepare(`
        DELETE FROM automation_jobs
        WHERE request_id = ? AND bot_id IN (
          SELECT bot_id FROM automation_bots WHERE bot_type = 'DOCUMENT_VERIFICATION'
        )
      `).run(requestId);
      db.prepare("UPDATE document_requests SET status = 'VALIDATING' WHERE request_id = ?").run(requestId);

      const maintenance = runMaintenanceTick();
      expect(maintenance.requeuedValidations).toBeGreaterThanOrEqual(1);

      const recoveryJob = db.prepare(`
        SELECT j.status FROM automation_jobs j JOIN automation_bots b ON b.bot_id = j.bot_id
        WHERE j.request_id = ? AND b.bot_type = 'DOCUMENT_VERIFICATION'
          AND j.idempotency_key LIKE 'verify:recovery:%'
      `).get(requestId) as any;
      expect(recoveryJob.status).toBe('PENDING');

      await drainAvailableJobs(15);
      const recovered = db.prepare('SELECT status FROM document_requests WHERE request_id = ?').get(requestId) as any;
      expect(recovered.status).toBe('PENDING_DEPT_REVIEW');
    } finally {
      config.autoApprovalEnabled = previousEnabled;
    }
  });

  it('auto-archives READY requests after the retention window', async () => {
    const requestId = await createRequest(studentToken, noDocumentTypeId, []);
    await drainAvailableJobs(15);
    await verifyAndApprove(requestId);
    await drainAvailableJobs(20);

    const ready = getDatabase().prepare('SELECT status FROM document_requests WHERE request_id = ?').get(requestId) as any;
    expect(ready.status).toBe('READY');

    getDatabase().prepare(`UPDATE document_requests SET completed_at = datetime('now', '-30 days') WHERE request_id = ?`).run(requestId);

    // A disabled bot must not crash the worker's maintenance loop.
    getDatabase().prepare("UPDATE automation_bots SET is_active = 0 WHERE bot_type = 'ARCHIVE'").run();
    const blocked = runMaintenanceTick();
    expect(blocked.archived).toBe(0);
    getDatabase().prepare("UPDATE automation_bots SET is_active = 1 WHERE bot_type = 'ARCHIVE'").run();

    const tick = runMaintenanceTick();
    expect(tick.archived).toBeGreaterThanOrEqual(1);

    await drainAvailableJobs(15);
    const closed = getDatabase().prepare('SELECT status FROM document_requests WHERE request_id = ?').get(requestId) as any;
    expect(closed.status).toBe('CLOSED');
  });

  it('can simulate the two human decisions only when demo auto-approval is enabled', async () => {
    const previous = config.autoApproveDemo;
    config.autoApproveDemo = true;
    try {
      const requestId = await createRequest(studentToken, noDocumentTypeId, []);
      await drainAvailableJobs(30);
      const loaded = await request(app)
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${studentToken}`);
      expect(loaded.body.data.status).toBe('READY');
      expect(loaded.body.data.steps[0].decision).toBe('APPROVED');
      expect(loaded.body.data.steps[1].decision).toBe('APPROVED');
      expect(loaded.body.data.generated_id).toBeDefined();
    } finally {
      config.autoApproveDemo = previous;
    }
  });

  it('auto-approves validated requests with the production policy, without impersonating a human', async () => {
    const previousEnabled = config.autoApprovalEnabled;
    const previousTypes = config.autoApprovalDocumentTypes;
    const previousConfidence = config.autoApprovalMinConfidence;
    config.autoApprovalEnabled = true;
    config.autoApprovalDocumentTypes = ['*'];
    config.autoApprovalMinConfidence = 0.85;
    try {
      const requestId = await createRequest(studentToken, noDocumentTypeId, []);
      await drainAvailableJobs(30);
      const loaded = await request(app)
        .get(`/api/v1/requests/${requestId}`)
        .set('Authorization', `Bearer ${studentToken}`);
      expect(loaded.body.data.status).toBe('READY');
      expect(loaded.body.data.steps[0].decision).toBe('APPROVED');
      expect(loaded.body.data.steps[1].decision).toBe('APPROVED');
      expect(loaded.body.data.generated_id).toBeDefined();

      const actions = loaded.body.data.history.map((entry: any) => entry.action);
      expect(actions).toContain('AUTO_DEPARTMENT_VERIFIED');
      expect(actions).toContain('AUTO_FACULTY_APPROVED');

      const steps = getDatabase().prepare('SELECT decided_by FROM approval_steps WHERE request_id = ?').all(requestId) as any[];
      expect(steps.every((step) => step.decided_by === null)).toBe(true);

      const audit = getDatabase().prepare(`
        SELECT COUNT(*) AS count FROM audit_logs
        WHERE action = 'SYSTEM_AUTO_APPROVAL' AND resource_id = ?
      `).get(requestId) as any;
      expect(audit.count).toBe(1);
    } finally {
      config.autoApprovalEnabled = previousEnabled;
      config.autoApprovalDocumentTypes = previousTypes;
      config.autoApprovalMinConfidence = previousConfidence;
    }
  });

  it('sweeps existing pending requests when production auto-approval is enabled', async () => {
    const previousEnabled = config.autoApprovalEnabled;
    config.autoApprovalEnabled = false;
    let requestId = '';
    try {
      requestId = await createRequest(studentToken, noDocumentTypeId, []);
      await drainAvailableJobs(15);
      const pending = getDatabase().prepare('SELECT status FROM document_requests WHERE request_id = ?').get(requestId) as any;
      expect(pending.status).toBe('PENDING_DEPT_REVIEW');

      config.autoApprovalEnabled = true;
      const tick = runMaintenanceTick();
      expect(tick.autoApproved).toBeGreaterThanOrEqual(1);
      await drainAvailableJobs(20);
      const ready = getDatabase().prepare('SELECT status FROM document_requests WHERE request_id = ?').get(requestId) as any;
      expect(ready.status).toBe('READY');
    } finally {
      config.autoApprovalEnabled = previousEnabled;
    }
  });

  it('reports a worker heartbeat as ONLINE, STALE, or OFFLINE', () => {
    recordWorkerHeartbeat('resilience-test-worker');
    const online = getWorkerHeartbeat(30_000);
    expect(online.status).toBe('ONLINE');
    expect(online.workerId).toBe('resilience-test-worker');

    const db = getDatabase();
    const writeHeartbeat = (ageMs: number) => {
      db.prepare(`
        INSERT INTO system_settings (key, value, description, updated_at)
        VALUES ('automation_worker_heartbeat', ?, 'test heartbeat', datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
      `).run(JSON.stringify({ workerId: 'resilience-test-worker', lastSeenAt: new Date(Date.now() - ageMs).toISOString() }));
    };

    writeHeartbeat(45_000);
    expect(getWorkerHeartbeat(30_000).status).toBe('STALE');

    writeHeartbeat(180_000);
    expect(getWorkerHeartbeat(30_000).status).toBe('OFFLINE');
  });
});
