/**
 * ============================================================================
 * MODULE: Document Vault & Version Control Controller (documents.controller.ts)
 * ============================================================================
 * 
 * ROLE & PURPOSE:
 * Core controller managing institutional digital assets, file storage metadata,
 * multi-version lineages, confidential access control, AI OCR indexing,
 * document sharing, and audit logging.
 * 
 * WHAT THIS MODULE DOES:
 * 1. `uploadDocument()`:
 *    - Validates file payload, calculates MIME and extension types.
 *    - Generates atomic database records in `documents`, `document_versions` (v1),
 *      and `document_tags`.
 *    - Indexes extracted OCR text for full-text semantic searching.
 * 2. `listDocuments()`:
 *    - Implements paginated retrieval with role-based filtering (students only
 *      see their own docs; faculty/admins see departmental/system docs).
 *    - Supports search filters across title, original filename, and OCR text.
 * 3. `getDocument()`:
 *    - Fetches comprehensive document metadata, active version, category, and tags.
 * 4. `uploadNewVersion()`:
 *    - Increments document version counter (v2, v3, etc.) while preserving all
 *      historical versions and binaries on disk.
 * 5. `downloadDocument()` & `downloadVersion()`:
 *    - Streams secure binary file contents to authenticated clients with strict
 *      audit access logs.
 * 6. `softDeleteDocument()`:
 *    - Soft deletes document records (`is_deleted = 1`) ensuring data preservation.
 * 7. `shareDocument()`:
 *    - Generates institutional sharing permissions and dispatches notifications.
 * ============================================================================
 */

import { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../db/database';
import { sendSuccess, sendError } from '../utils/response';
import { publishLiveEvent } from '../services/live-events.service';
import { recordAuditLog } from '../middleware/audit.middleware';
import { DocumentType } from '../types';
import { enqueueAutomationJob } from '../automation/engine/jobQueue';
import { canManageDocument, canReadDocument, documentScopeSql } from '../services/document-access.service';

export class DocumentsController {
  static async uploadDocument(req: Request, res: Response): Promise<void> {
    try {
      if (!req.file) {
        sendError(res, 'NO_FILE_UPLOADED', 'Please select a document file to upload', 400);
        return;
      }

      const {
        title,
        category_id,
        department_id,
        is_confidential = false,
        tags = '[]',
      } = req.body;

      if (!title) {
        sendError(res, 'VALIDATION_ERROR', 'Document title is required', 400);
        return;
      }

      const user = req.user!;
      const db = getDatabase();
      const documentId = uuidv4();
      const versionId = uuidv4();

      // Determine file type
      const ext = path.extname(req.file.originalname).toLowerCase().replace('.', '');
      let fileType: DocumentType = 'other';
      if (['pdf'].includes(ext)) fileType = 'pdf';
      else if (['docx', 'doc'].includes(ext)) fileType = 'docx';
      else if (['xlsx', 'xls', 'csv'].includes(ext)) fileType = 'excel';
      else if (['png', 'jpg', 'jpeg', 'tiff'].includes(ext)) fileType = 'image';

      const deptId = user.role === 'SUPER_ADMIN' ? (department_id || user.departmentId || null) : (user.departmentId || null);
      const isConfidentialVal = (is_confidential === true || is_confidential === 'true' || is_confidential === 1) ? 1 : 0;

      // Atomic Transaction: Document + Initial Version + Tags + Notification + Audit
      const saveDocTx = db.transaction(() => {
        db.prepare(`
          INSERT INTO documents (
            document_id, title, file_path, file_name, file_type, file_size, mime_type,
            uploaded_by, department_id, category_id, ocr_text, verification_status,
            is_confidential, version, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'PENDING', ?, 1, 'active', datetime('now'), datetime('now'))
        `).run(
          documentId,
          title.trim(),
          req.file!.path,
          req.file!.originalname,
          fileType,
          req.file!.size,
          req.file!.mimetype,
          user.userId,
          deptId,
          category_id || null,
          isConfidentialVal
        );

        // Version 1
        db.prepare(`
          INSERT INTO document_versions (
            version_id, document_id, version_number, file_path, file_name, file_size,
            uploaded_by, change_description, created_at
          ) VALUES (?, ?, 1, ?, ?, ?, ?, 'Initial upload', datetime('now'))
        `).run(
          versionId,
          documentId,
          req.file!.path,
          req.file!.originalname,
          req.file!.size,
          user.userId
        );

        // Tags
        let parsedTags: string[] = [];
        try {
          parsedTags = typeof tags === 'string' ? JSON.parse(tags) : tags;
        } catch {
          parsedTags = [];
        }

        if (Array.isArray(parsedTags)) {
          const insertTag = db.prepare('INSERT OR IGNORE INTO document_tags (document_id, tag_id) VALUES (?, ?)');
          for (const tagId of parsedTags) {
            insertTag.run(documentId, tagId);
          }
        }

        // Notification for user
        db.prepare(`
          INSERT INTO notifications (notification_id, user_id, type, title, message, is_read, related_resource_type, related_resource_id, created_at)
          VALUES (?, ?, 'in_app', 'Document Uploaded', ?, 0, 'document', ?, datetime('now'))
        `).run(
          uuidv4(),
          user.userId,
          `Your document "${title}" was uploaded securely and queued for automated text extraction.`,
          documentId
        );
      });

      saveDocTx();

      const automationJobId = enqueueAutomationJob({
        botType: 'DOCUMENT_INTAKE',
        documentId,
        idempotencyKey: `intake:upload:${documentId}`,
        priority: 2,
      });

      recordAuditLog(user.userId, 'DOCUMENT_UPLOAD', 'DOCUMENT', documentId, req.ip, req.headers['user-agent'] as string, {
        title,
        file_name: req.file.originalname,
        size: req.file.size,
        mime_type: req.file.mimetype,
      });

      // Return created document
      const created = db.prepare(`
        SELECT d.*, u.full_name as uploader_name, c.name as category_name, c.color as category_color, dept.name as department_name
        FROM documents d
        LEFT JOIN users u ON d.uploaded_by = u.user_id
        LEFT JOIN doc_categories c ON d.category_id = c.category_id
        LEFT JOIN departments dept ON d.department_id = dept.department_id
        WHERE d.document_id = ?
      `).get(documentId) as any;

      publishLiveEvent('document:changed', { resource: 'document', id: created?.document_id, actor_user_id: user.userId });
      sendSuccess(res, {
        ...created,
        is_confidential: Boolean(created.is_confidential),
        automation_job_id: automationJobId,
      }, undefined, 201);
    } catch (err: any) {
      sendError(res, 'UPLOAD_ERROR', err.message, 500);
    }
  }

  static async listDocuments(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string || '1', 10);
      const limit = parseInt(req.query.limit as string || '10', 10);
      const offset = (page - 1) * limit;
      const search = (req.query.search as string || '').trim();
      const categoryId = (req.query.category_id as string || '').trim();
      const departmentId = (req.query.department_id as string || '').trim();
      const status = (req.query.status as string || 'active').trim();
      const uploaderId = (req.query.uploaded_by as string || '').trim();
      const sortBy = (req.query.sortBy as string || 'created_at').trim();
      const sortOrder = (req.query.sortOrder as string || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

      const user = req.user!;
      const db = getDatabase();

      let whereClauses: string[] = ['1=1'];
      let params: any[] = [];

      // Status filter
      if (status && status !== 'all') {
        whereClauses.push('d.status = ?');
        params.push(status);
      } else {
        whereClauses.push("d.status != 'deleted'");
      }

      // Single source of truth for document visibility. Students see only
      // their own uploads or documents explicitly shared with them.
      const scope = documentScopeSql(user);
      whereClauses.push(scope.clause);
      params.push(...scope.params);

      if (search) {
        whereClauses.push('(d.title LIKE ? OR d.file_name LIKE ? OR d.ocr_text LIKE ?)');
        const term = `%${search}%`;
        params.push(term, term, term);
      }

      if (categoryId) {
        whereClauses.push('d.category_id = ?');
        params.push(categoryId);
      }

      if (departmentId) {
        whereClauses.push('d.department_id = ?');
        params.push(departmentId);
      }

      if (uploaderId) {
        whereClauses.push('d.uploaded_by = ?');
        params.push(uploaderId);
      }

      const whereSql = whereClauses.join(' AND ');

      // Total count
      const countRow = db.prepare(`SELECT COUNT(*) as total FROM documents d WHERE ${whereSql}`).get(...params) as { total: number };
      const total = countRow.total;
      const totalPages = Math.ceil(total / limit);

      const allowedSortCols = ['title', 'file_size', 'created_at', 'updated_at', 'version', 'status'];
      const safeSort = allowedSortCols.includes(sortBy) ? `d.${sortBy}` : 'd.created_at';

      const documents = db.prepare(`
        SELECT d.*, 
               u.full_name as uploader_name, u.email as uploader_email,
               c.name as category_name, c.color as category_color,
               dept.name as department_name, dept.code as department_code
        FROM documents d
        LEFT JOIN users u ON d.uploaded_by = u.user_id
        LEFT JOIN doc_categories c ON d.category_id = c.category_id
        LEFT JOIN departments dept ON d.department_id = dept.department_id
        WHERE ${whereSql}
        ORDER BY ${safeSort} ${sortOrder}
        LIMIT ? OFFSET ?
      `).all(...params, limit, offset) as any[];

      // Populate tags for each document
      const docIds = documents.map(d => d.document_id);
      let tagsByDoc: Record<string, any[]> = {};
      if (docIds.length > 0) {
        const placeholders = docIds.map(() => '?').join(',');
        const tagRows = db.prepare(`
          SELECT dt.document_id, t.tag_id, t.name, t.color
          FROM document_tags dt
          JOIN tags t ON dt.tag_id = t.tag_id
          WHERE dt.document_id IN (${placeholders})
        `).all(...docIds) as any[];

        tagRows.forEach(row => {
          if (!tagsByDoc[row.document_id]) tagsByDoc[row.document_id] = [];
          tagsByDoc[row.document_id].push({ tag_id: row.tag_id, name: row.name, color: row.color });
        });
      }

      const formatted = documents.map(d => ({
        ...d,
        is_confidential: Boolean(d.is_confidential),
        tags: tagsByDoc[d.document_id] || [],
      }));

      sendSuccess(res, formatted, {
        page,
        limit,
        total,
        totalPages,
      });
    } catch (err: any) {
      sendError(res, 'DOCS_LIST_ERROR', err.message, 500);
    }
  }

  static async getDocumentById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const user = req.user!;
      const db = getDatabase();

      const document = db.prepare(`
        SELECT d.*, 
               u.full_name as uploader_name, u.email as uploader_email,
               c.name as category_name, c.color as category_color,
               dept.name as department_name, dept.code as department_code
        FROM documents d
        LEFT JOIN users u ON d.uploaded_by = u.user_id
        LEFT JOIN doc_categories c ON d.category_id = c.category_id
        LEFT JOIN departments dept ON d.department_id = dept.department_id
        WHERE d.document_id = ?
      `).get(id) as any;

      if (!document) {
        sendError(res, 'DOCUMENT_NOT_FOUND', 'Document not found', 404);
        return;
      }

      // Check IDOR/authorization
      if (!canReadDocument(user, document)) {
        sendError(res, 'FORBIDDEN_DOCUMENT_ACCESS', 'You do not have permission to view this document', 403);
        return;
      }

      // Get tags
      const tags = db.prepare(`
        SELECT t.tag_id, t.name, t.color
        FROM document_tags dt
        JOIN tags t ON dt.tag_id = t.tag_id
        WHERE dt.document_id = ?
      `).all(id) as any[];

      // Get versions
      const versions = db.prepare(`
        SELECT v.*, u.full_name as uploader_name
        FROM document_versions v
        LEFT JOIN users u ON v.uploaded_by = u.user_id
        WHERE v.document_id = ?
        ORDER BY v.version_number DESC
      `).all(id) as any[];

      sendSuccess(res, {
        ...document,
        is_confidential: Boolean(document.is_confidential),
        tags,
        versions,
      });
    } catch (err: any) {
      sendError(res, 'DOCUMENT_GET_ERROR', err.message, 500);
    }
  }

  static async updateDocumentMetadata(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { title, category_id, is_confidential, status, tags } = req.body;
      const user = req.user!;
      const db = getDatabase();

      const doc = db.prepare('SELECT * FROM documents WHERE document_id = ?').get(id) as any;
      if (!doc) {
        sendError(res, 'DOCUMENT_NOT_FOUND', 'Document not found', 404);
        return;
      }
      // Authorize
      if (!canManageDocument(user, doc)) {
        sendError(res, 'FORBIDDEN', 'You can only update your own documents', 403);
        return;
      }

      const newTitle = title !== undefined ? title.trim() : doc.title;
      const newCategory = category_id !== undefined ? category_id : doc.category_id;
      const newConfidential = is_confidential !== undefined ? (is_confidential ? 1 : 0) : doc.is_confidential;
      const newStatus = status !== undefined ? status : doc.status;

      db.prepare(`
        UPDATE documents
        SET title = ?, category_id = ?, is_confidential = ?, status = ?, updated_at = datetime('now')
        WHERE document_id = ?
      `).run(newTitle, newCategory, newConfidential, newStatus, id);

      if (tags && Array.isArray(tags)) {
        db.prepare('DELETE FROM document_tags WHERE document_id = ?').run(id);
        const insertTag = db.prepare('INSERT INTO document_tags (document_id, tag_id) VALUES (?, ?)');
        for (const tagId of tags) {
          insertTag.run(id, tagId);
        }
      }

      recordAuditLog(user.userId, 'DOCUMENT_UPDATE', 'DOCUMENT', id, req.ip, req.headers['user-agent'] as string, {
        changes: { title: newTitle, category_id: newCategory, is_confidential: newConfidential }
      });

      const updated = db.prepare('SELECT * FROM documents WHERE document_id = ?').get(id) as any;
      publishLiveEvent('document:changed', { resource: 'document', id: String(id), actor_user_id: user.userId });
      sendSuccess(res, { ...updated, is_confidential: Boolean(updated.is_confidential) });
    } catch (err: any) {
      sendError(res, 'DOCUMENT_UPDATE_ERROR', err.message, 500);
    }
  }

  static async uploadNewVersion(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { change_description = 'Updated document version' } = req.body;
      const user = req.user!;

      if (!req.file) {
        sendError(res, 'NO_FILE_UPLOADED', 'Please upload a new file for this version', 400);
        return;
      }

      const db = getDatabase();
      const doc = db.prepare('SELECT * FROM documents WHERE document_id = ?').get(id) as any;
      if (!doc) {
        sendError(res, 'DOCUMENT_NOT_FOUND', 'Document not found', 404);
        return;
      }

      // Check authorization
      if (!canManageDocument(user, doc)) {
        sendError(res, 'FORBIDDEN', 'You cannot update this document version', 403);
        return;
      }

      const nextVersionNumber = doc.version + 1;
      const versionId = uuidv4();

      const updateTx = db.transaction(() => {
        // Add version record
        db.prepare(`
          INSERT INTO document_versions (
            version_id, document_id, version_number, file_path, file_name, file_size,
            uploaded_by, change_description, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `).run(
          versionId,
          id,
          nextVersionNumber,
          req.file!.path,
          req.file!.originalname,
          req.file!.size,
          user.userId,
          change_description
        );

        // Update main document pointer
        db.prepare(`
          UPDATE documents 
          SET file_path = ?, file_name = ?, file_size = ?, mime_type = ?, version = ?,
              file_hash = NULL, ocr_text = NULL, extraction_confidence = NULL,
              verification_status = 'PENDING', validation_details = NULL, processed_at = NULL,
              updated_at = datetime('now')
          WHERE document_id = ?
        `).run(
          req.file!.path,
          req.file!.originalname,
          req.file!.size,
          req.file!.mimetype,
          nextVersionNumber,
          id
        );
      });

      updateTx();

      const automationJobId = enqueueAutomationJob({
        botType: 'DOCUMENT_INTAKE', documentId: String(id),
        idempotencyKey: `intake:version:${id}:${nextVersionNumber}`, priority: 2,
      });

      recordAuditLog(user.userId, 'DOCUMENT_VERSION_CREATE', 'DOCUMENT', id, req.ip, req.headers['user-agent'] as string, {
        version: nextVersionNumber,
        file_name: req.file.originalname,
        size: req.file.size,
      });

      const updated = db.prepare('SELECT * FROM documents WHERE document_id = ?').get(id) as any;
      publishLiveEvent('document:changed', { resource: 'document', id: String(id), actor_user_id: user.userId });
      sendSuccess(res, { ...updated, is_confidential: Boolean(updated.is_confidential), automation_job_id: automationJobId }, undefined, 201);
    } catch (err: any) {
      sendError(res, 'VERSION_UPLOAD_ERROR', err.message, 500);
    }
  }

  static async getDocumentVersions(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const db = getDatabase();

      const document = db.prepare('SELECT * FROM documents WHERE document_id = ?').get(id) as any;
      if (!document) {
        sendError(res, 'DOCUMENT_NOT_FOUND', 'Document not found', 404);
        return;
      }
      if (!canReadDocument(req.user!, document)) {
        sendError(res, 'FORBIDDEN_DOCUMENT_ACCESS', 'You do not have permission to view this document history', 403);
        return;
      }

      const versions = db.prepare(`
        SELECT v.*, u.full_name as uploader_name, u.email as uploader_email
        FROM document_versions v
        LEFT JOIN users u ON v.uploaded_by = u.user_id
        WHERE v.document_id = ?
        ORDER BY v.version_number DESC
      `).all(id) as any[];

      sendSuccess(res, versions);
    } catch (err: any) {
      sendError(res, 'VERSIONS_LIST_ERROR', err.message, 500);
    }
  }

  static async downloadDocument(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const user = req.user!;
      const db = getDatabase();

      const doc = db.prepare('SELECT * FROM documents WHERE document_id = ?').get(id) as any;
      if (!doc) {
        sendError(res, 'DOCUMENT_NOT_FOUND', 'Document not found', 404);
        return;
      }

      // Check IDOR
      if (!canReadDocument(user, doc)) {
        sendError(res, 'FORBIDDEN', 'Access to download this document is restricted', 403);
        return;
      }

      if (!fs.existsSync(doc.file_path)) {
        sendError(res, 'DOCUMENT_FILE_MISSING', 'The stored document file is unavailable. Contact an administrator.', 404);
        return;
      }

      recordAuditLog(user.userId, 'DOCUMENT_DOWNLOAD', 'DOCUMENT', id, req.ip, req.headers['user-agent'] as string, {
        file_name: doc.file_name,
        version: doc.version,
      });

      const sanitizedFilename = doc.file_name.replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${sanitizedFilename}"; filename*=UTF-8''${encodeURIComponent(doc.file_name)}`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');

      const fileStream = fs.createReadStream(doc.file_path);
      fileStream.pipe(res);
    } catch (err: any) {
      sendError(res, 'DOWNLOAD_ERROR', err.message, 500);
    }
  }

  static async downloadDocumentVersion(req: Request, res: Response): Promise<void> {
    try {
      const { id, versionNumber } = req.params;
      const user = req.user!;
      const db = getDatabase();

      const version = db.prepare(`
        SELECT v.*, d.document_id, d.is_confidential, d.uploaded_by as doc_uploader, d.department_id AS doc_department_id
        FROM document_versions v
        JOIN documents d ON v.document_id = d.document_id
        WHERE v.document_id = ? AND v.version_number = ?
      `).get(id, versionNumber) as any;

      if (!version) {
        sendError(res, 'VERSION_NOT_FOUND', 'Document version not found', 404);
        return;
      }

      if (!canReadDocument(user, version)) {
        sendError(res, 'FORBIDDEN', 'Access to download this version is restricted', 403);
        return;
      }

      if (!fs.existsSync(version.file_path)) {
        sendError(res, 'DOCUMENT_FILE_MISSING', 'The stored document version is unavailable. Contact an administrator.', 404);
        return;
      }

      recordAuditLog(user.userId, 'DOCUMENT_VERSION_DOWNLOAD', 'DOCUMENT', id, req.ip, req.headers['user-agent'] as string, {
        version: versionNumber,
        file_name: version.file_name,
      });

      const sanitizedVersionFilename = version.file_name.replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${sanitizedVersionFilename}"; filename*=UTF-8''${encodeURIComponent(version.file_name)}`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');

      fs.createReadStream(version.file_path).pipe(res);
    } catch (err: any) {
      sendError(res, 'VERSION_DOWNLOAD_ERROR', err.message, 500);
    }
  }

  static async deleteDocument(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const user = req.user!;
      const db = getDatabase();

      const doc = db.prepare('SELECT * FROM documents WHERE document_id = ?').get(id) as any;
      if (!doc) {
        sendError(res, 'DOCUMENT_NOT_FOUND', 'Document not found', 404);
        return;
      }

      if (!canManageDocument(user, doc)) {
        sendError(res, 'FORBIDDEN', 'You cannot delete this document', 403);
        return;
      }

      const activeRequest = db.prepare(`
        SELECT 1 FROM request_documents rd JOIN document_requests r ON r.request_id = rd.request_id
        WHERE rd.document_id = ? AND r.status NOT IN ('READY', 'CLOSED', 'REJECTED', 'FAILED') LIMIT 1
      `).get(id);
      if (activeRequest) {
        sendError(res, 'ACTIVE_REQUEST_ATTACHED', 'This document is attached to an active university request and cannot be deleted', 400);
        return;
      }

      // Soft delete
      db.prepare("UPDATE documents SET status = 'deleted', updated_at = datetime('now') WHERE document_id = ?").run(id);

      recordAuditLog(user.userId, 'DOCUMENT_SOFT_DELETE', 'DOCUMENT', id, req.ip, req.headers['user-agent'] as string);

      publishLiveEvent('document:changed', { resource: 'document', id: String(id), actor_user_id: user.userId });
      sendSuccess(res, { message: 'Document has been archived and moved to trash.' });
    } catch (err: any) {
      sendError(res, 'DOCUMENT_DELETE_ERROR', err.message, 500);
    }
  }

  static async shareDocument(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { recipient_email, message = '' } = req.body;
      const user = req.user!;
      const db = getDatabase();

      const doc = db.prepare('SELECT * FROM documents WHERE document_id = ?').get(id) as any;
      if (!doc) {
        sendError(res, 'DOCUMENT_NOT_FOUND', 'Document not found', 404);
        return;
      }

      if (!canManageDocument(user, doc)) {
        sendError(res, 'FORBIDDEN', 'You can only share documents you are authorized to manage', 403);
        return;
      }

      // Resolve the recipient account by email (validated by shareDocumentSchema)
      const targetUser = db
        .prepare('SELECT user_id, full_name, email, is_active FROM users WHERE email = ?')
        .get(String(recipient_email).toLowerCase()) as any;
      if (!targetUser) {
        sendError(res, 'USER_NOT_FOUND', 'No user found with this email address', 404);
        return;
      }
      if (!targetUser.is_active) {
        sendError(res, 'USER_INACTIVE', 'This user account is deactivated and cannot receive shares', 400);
        return;
      }

      db.prepare(`
        INSERT INTO document_shares (document_id, user_id, shared_by, created_at)
        VALUES (?, ?, ?, datetime('now'))
        ON CONFLICT(document_id, user_id) DO UPDATE SET shared_by = excluded.shared_by, created_at = datetime('now')
      `).run(id, targetUser.user_id, user.userId);

      // Send in-app notification to the recipient
      db.prepare(`
        INSERT INTO notifications (notification_id, user_id, type, title, message, is_read, related_resource_type, related_resource_id, created_at)
        VALUES (?, ?, 'in_app', 'Document Shared with You', ?, 0, 'document', ?, datetime('now'))
      `).run(
        uuidv4(),
        targetUser.user_id,
        `${user.userId === targetUser.user_id ? 'You' : user.email} shared document "${doc.title}" with you.${message ? ` Note: ${message}` : ''}`,
        id
      );

      recordAuditLog(user.userId, 'DOCUMENT_SHARE', 'DOCUMENT', id, req.ip, req.headers['user-agent'] as string, {
        recipients: [targetUser.user_id],
        recipient_email: targetUser.email,
      });

      publishLiveEvent('document:changed', { resource: 'document', id: String(id), actor_user_id: user.userId, target_user_id: targetUser.user_id });
      sendSuccess(res, { message: `Document shared with ${targetUser.full_name}.` });
    } catch (err: any) {
      sendError(res, 'SHARE_ERROR', err.message, 500);
    }
  }
}
