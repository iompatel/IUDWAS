import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../db/database';
import { config } from '../config';

export interface GeneratedCertificate {
  generated_id: string;
  request_id: string;
  document_number: string;
  file_path: string;
  file_name: string;
  verification_code: string;
  generated_at: string;
}

function createReference(requestNumber: string): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `IU-${year}-${requestNumber.replace(/[^A-Z0-9]/gi, '').slice(-8)}-${suffix}`;
}

/** Generates a real PDF certificate with a QR-backed public verification code. */
export async function generateCertificate(requestId: string, generatedBy?: string | null): Promise<GeneratedCertificate> {
  const db = getDatabase();
  const existing = db
    .prepare('SELECT * FROM generated_documents WHERE request_id = ? ORDER BY generated_at DESC LIMIT 1')
    .get(requestId) as GeneratedCertificate | undefined;
  if (existing) return existing;

  const request = db.prepare(`
    SELECT r.*, dt.name AS document_type_name, u.full_name, u.email,
           d.name AS department_name, s.enrollment_number, s.semester,
           s.academic_year, c.name AS course_name, c.code AS course_code
    FROM document_requests r
    JOIN document_types dt ON dt.type_id = r.document_type_id
    JOIN users u ON u.user_id = r.requester_id
    LEFT JOIN departments d ON d.department_id = r.department_id
    LEFT JOIN students s ON s.user_id = r.requester_id
    LEFT JOIN courses c ON c.course_id = s.course_id
    WHERE r.request_id = ?
  `).get(requestId) as any;

  if (!request) throw new Error('Certificate request was not found');
  if (request.status !== 'APPROVED' && request.status !== 'GENERATING') {
    throw new Error('Certificate generation requires a fully approved request');
  }

  const template = db.prepare(`
    SELECT name, body_template FROM document_templates
    WHERE document_type_id = ? AND is_active = 1 ORDER BY created_at DESC LIMIT 1
  `).get(request.document_type_id) as any;

  const generatedId = uuidv4();
  const documentNumber = createReference(request.request_number);
  const verificationCode = crypto.randomBytes(24).toString('hex');
  const generatedDir = path.join(config.uploadDir, 'generated');
  await fs.promises.mkdir(generatedDir, { recursive: true });
  const fileName = `${documentNumber}.pdf`;
  const filePath = path.join(generatedDir, fileName);
  const verificationUrl = `${config.publicBaseUrl}/api/v1/certificates/verify/${verificationCode}`;
  const qrBuffer = await QRCode.toBuffer(verificationUrl, { width: 220, margin: 1, errorCorrectionLevel: 'H' });

  await new Promise<void>((resolve, reject) => {
    const pdf = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 54, info: {
      Title: request.document_type_name,
      Author: 'IU-DWAS University Registrar',
      Subject: `Official certificate ${documentNumber}`,
    }});
    const output = fs.createWriteStream(filePath, { flags: 'wx' });
    output.once('finish', resolve);
    output.once('error', reject);
    pdf.once('error', reject);
    pdf.pipe(output);

    const width = pdf.page.width;
    const height = pdf.page.height;
    pdf.rect(24, 24, width - 48, height - 48).lineWidth(3).stroke('#007AFF');
    pdf.rect(34, 34, width - 68, height - 68).lineWidth(1).stroke('#A7C7FF');
    pdf.fillColor('#0A2342').font('Helvetica-Bold').fontSize(25)
      .text('INTELLIGENT UNIVERSITY', 0, 72, { align: 'center' });
    pdf.fillColor('#50657A').font('Helvetica').fontSize(11)
      .text('Office of the University Registrar', 0, 105, { align: 'center' });
    pdf.fillColor('#007AFF').font('Helvetica-Bold').fontSize(30)
      .text(String(request.document_type_name).toUpperCase(), 0, 145, { align: 'center' });
    pdf.fillColor('#263746').font('Helvetica').fontSize(15)
      .text('This is to certify that', 0, 205, { align: 'center' });
    pdf.fillColor('#0A2342').font('Helvetica-Bold').fontSize(26)
      .text(request.full_name, 0, 238, { align: 'center' });

    const defaultDetails = request.enrollment_number
      ? `Enrollment No. ${request.enrollment_number}${request.course_name ? `, enrolled in ${request.course_name}` : ''}${request.department_name ? `, ${request.department_name}` : ''}, is a bona fide student of this University for academic year ${request.academic_year || 'current'}.`
      : `is associated with ${request.department_name || 'this University'} and has satisfied the requirements for this official document.`;
    const details = template?.body_template
      ? String(template.body_template)
          .replace(/{{student_name}}/g, request.full_name || '')
          .replace(/{{enrollment_number}}/g, request.enrollment_number || '')
          .replace(/{{department_name}}/g, request.department_name || '')
          .replace(/{{course_name}}/g, request.course_name || '')
          .replace(/{{academic_year}}/g, request.academic_year || '')
          .replace(/{{university_name}}/g, 'Intelligent University')
      : defaultDetails;
    pdf.fillColor('#34495E').font('Helvetica').fontSize(14)
      .text(details, 130, 295, { align: 'center', width: width - 260, lineGap: 6 });
    if (request.purpose) {
      pdf.fontSize(11).fillColor('#6B7280').text(`Purpose: ${request.purpose}`, 150, 370, {
        align: 'center', width: width - 300,
      });
    }

    pdf.image(qrBuffer, width - 142, height - 150, { width: 82 });
    pdf.fillColor('#64748B').fontSize(7).text('Scan to verify', width - 142, height - 65, { width: 82, align: 'center' });
    pdf.fillColor('#0A2342').font('Helvetica-Bold').fontSize(10)
      .text(`Reference: ${documentNumber}`, 60, height - 102);
    pdf.fillColor('#64748B').font('Helvetica').fontSize(9)
      .text(`Issued: ${new Date().toLocaleDateString('en-GB')}`, 60, height - 82)
      .text('Digitally generated by IU-DWAS after recorded validation and approval checks.', 60, height - 62);
    pdf.fillColor('#0A2342').font('Helvetica-Bold').fontSize(11)
      .text('University Registrar', width / 2 + 80, height - 85, { width: 180, align: 'center' });
    pdf.moveTo(width / 2 + 100, height - 93).lineTo(width / 2 + 240, height - 93).stroke('#0A2342');
    pdf.end();
  });

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO generated_documents (
      generated_id, request_id, document_number, file_path, file_name,
      verification_code, generated_by, generated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(generatedId, requestId, documentNumber, filePath, fileName, verificationCode, generatedBy || null);

  return {
    generated_id: generatedId,
    request_id: requestId,
    document_number: documentNumber,
    file_path: filePath,
    file_name: fileName,
    verification_code: verificationCode,
    generated_at: now,
  };
}
