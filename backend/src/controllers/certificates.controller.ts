import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { getDatabase } from '../db/database';
import { canAccessRequest } from '../services/request-access.service';
import { recordAuditLog } from '../middleware/audit.middleware';
import { sendError, sendSuccess } from '../utils/response';

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character] as string));
}

function verificationPage(row: any | null): string {
  const valid = Boolean(row);
  const accent = valid ? '#34C759' : '#FF3B30';
  const heading = valid ? 'Certificate Verified' : 'Certificate Not Verified';
  const summary = valid
    ? 'This reference exists in the official IU-DWAS certificate registry.'
    : 'No official certificate matches this verification reference. Check the QR code or contact the Registrar.';
  const details = valid
    ? [
        ['Document', row.document_type_name],
        ['Recipient', row.recipient_name],
        ['Department', row.department_name || 'University-wide'],
        ['Request', row.request_number],
        ['Reference', row.document_number],
        ['Issued', row.generated_at ? new Date(`${String(row.generated_at).replace(' ', 'T')}Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'],
      ]
    : [];
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>${escapeHtml(heading)} · IU-DWAS</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
    background: radial-gradient(circle at 15% 10%, #dcecff 0, transparent 38%),
                radial-gradient(circle at 90% 90%, #e8e2ff 0, transparent 42%), #f5f5f7;
    color: #1c1c1e;
  }
  .card {
    width: 100%; max-width: 620px; background: rgba(255,255,255,.82); border: 1px solid rgba(255,255,255,.9);
    border-radius: 28px; padding: 32px; box-shadow: 0 24px 70px rgba(15,23,42,.14);
    backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px);
  }
  .brand { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 28px; }
  .brand strong { font-size: 13px; letter-spacing: .12em; text-transform: uppercase; color: #6e6e73; }
  .badge { display: inline-flex; align-items: center; gap: 7px; padding: 7px 12px; border-radius: 999px;
    background: ${accent}1a; color: ${accent}; font-size: 12px; font-weight: 700; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: ${accent}; }
  h1 { margin: 0 0 10px; font-size: clamp(26px, 5vw, 34px); letter-spacing: -.03em; }
  p.lead { margin: 0 0 24px; font-size: 15px; line-height: 1.6; color: #6e6e73; }
  dl { margin: 0; border-top: 1px solid rgba(60,60,67,.12); }
  .row { display: flex; justify-content: space-between; gap: 20px; padding: 14px 0; border-bottom: 1px solid rgba(60,60,67,.12); }
  dt { font-size: 13px; color: #6e6e73; }
  dd { margin: 0; font-size: 13px; font-weight: 650; text-align: right; overflow-wrap: anywhere; }
  footer { margin-top: 24px; font-size: 11px; line-height: 1.6; color: #8e8e93; }
  @media (prefers-color-scheme: dark) {
    body { background: radial-gradient(circle at 15% 10%, #102a46 0, transparent 40%),
                      radial-gradient(circle at 90% 90%, #2a1d4a 0, transparent 42%), #0b0b0d; color: #f5f5f7; }
    .card { background: rgba(28,28,30,.8); border-color: rgba(255,255,255,.1); box-shadow: 0 24px 70px rgba(0,0,0,.5); }
    p.lead, dt { color: #a1a1a6; }
    dl, .row { border-color: rgba(235,235,245,.14); }
    footer { color: #8e8e93; }
  }
</style>
</head>
<body>
<main class="card">
  <div class="brand"><strong>Intelligent University</strong><span class="badge"><span class="dot"></span>${valid ? 'Verified' : 'Not verified'}</span></div>
  <h1>${escapeHtml(heading)}</h1>
  <p class="lead">${escapeHtml(summary)}</p>
  ${valid ? `<dl>${details.map(([label, value]) => `<div class="row"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>` : ''}
  <footer>Official records are issued only after recorded validation and approval checks. Verification confirms registry presence; it does not replace the downloadable certificate. IU-DWAS · Office of the University Registrar.</footer>
</main>
</body>
</html>`;
}

export class CertificatesController {
  static verifyPublic(req: Request, res: Response): void {
    try {
      const row = getDatabase().prepare(`
        SELECT gd.document_number, gd.generated_at, r.request_number, r.status,
               dt.name AS document_type_name, u.full_name AS recipient_name,
               d.name AS department_name
        FROM generated_documents gd JOIN document_requests r ON r.request_id = gd.request_id
        JOIN document_types dt ON dt.type_id = r.document_type_id
        JOIN users u ON u.user_id = r.requester_id LEFT JOIN departments d ON d.department_id = r.department_id
        WHERE gd.verification_code = ?
      `).get(req.params.code) as any;
      const wantsHtml = req.accepts(['json', 'html']) === 'html';
      if (!row) {
        if (wantsHtml) {
          res.status(404)
            .setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
            .setHeader('X-Robots-Tag', 'noindex, nofollow')
            .type('html')
            .send(verificationPage(null));
          return;
        }
        sendError(res, 'CERTIFICATE_NOT_VALID', 'No certificate matches this verification code', 404);
        return;
      }
      if (wantsHtml) {
        res.status(200)
          .setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
          .setHeader('X-Robots-Tag', 'noindex, nofollow')
          .type('html')
          .send(verificationPage(row));
        return;
      }
      sendSuccess(res, { valid: true, ...row, issuer: 'Intelligent University Registrar' });
    } catch (error: any) {
      sendError(res, 'CERTIFICATE_VERIFY_ERROR', error.message, 500);
    }
  }

  static getForRequest(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const request = db.prepare('SELECT * FROM document_requests WHERE request_id = ?').get(req.params.id) as any;
      if (!request) { sendError(res, 'REQUEST_NOT_FOUND', 'Document request was not found', 404); return; }
      if (!canAccessRequest(req.user!, request)) { sendError(res, 'CERTIFICATE_FORBIDDEN', 'You cannot access this certificate', 403); return; }
      const generated = db.prepare(`
        SELECT generated_id, request_id, document_number, file_name, verification_code, generated_at
        FROM generated_documents WHERE request_id = ? ORDER BY generated_at DESC LIMIT 1
      `).get(request.request_id);
      if (!generated) { sendError(res, 'CERTIFICATE_NOT_READY', 'Certificate has not been generated yet', 404); return; }
      sendSuccess(res, generated);
    } catch (error: any) {
      sendError(res, 'CERTIFICATE_GET_ERROR', error.message, 500);
    }
  }

  static download(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const generated = db.prepare(`
        SELECT gd.*, r.requester_id, r.department_id, r.assigned_to
        FROM generated_documents gd JOIN document_requests r ON r.request_id = gd.request_id
        WHERE gd.generated_id = ?
      `).get(req.params.id) as any;
      if (!generated) { sendError(res, 'CERTIFICATE_NOT_FOUND', 'Generated certificate was not found', 404); return; }
      if (!canAccessRequest(req.user!, generated)) { sendError(res, 'CERTIFICATE_FORBIDDEN', 'You cannot download this certificate', 403); return; }
      if (!fs.existsSync(generated.file_path)) { sendError(res, 'CERTIFICATE_FILE_MISSING', 'Certificate file is unavailable', 404); return; }
      recordAuditLog(req.user!.userId, 'CERTIFICATE_DOWNLOAD', 'GENERATED_DOCUMENT', generated.generated_id, req.ip, req.headers['user-agent']);
      res.download(generated.file_path, path.basename(generated.file_name));
    } catch (error: any) {
      sendError(res, 'CERTIFICATE_DOWNLOAD_ERROR', error.message, 500);
    }
  }
}
