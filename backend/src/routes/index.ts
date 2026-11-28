/**
 * ============================================================================
 * MODULE: Centralized API v1 Master Router (routes/index.ts)
 * ============================================================================
 * 
 * ROLE & PURPOSE:
 * Top-level routing aggregator that mounts all domain-specific sub-routers onto
 * standard RESTful path endpoints under `/api/v1`.
 * 
 * ROUTING MAP:
 * - `/api/v1/auth`               -> User Authentication, JWT Tokens, Passwords, Avatars
 * - `/api/v1/users`              -> User Management (CRUD, Status, Password Resets)
 * - `/api/v1/departments`        -> Department Management & Hierarchy
 * - `/api/v1/documents`          -> Document Vault, Uploads, Versions, Sharing
 * - `/api/v1/categories`         -> Document Classification Categories
 * - `/api/v1/tags`               -> Metadata Taxonomy Tags
 * - `/api/v1/notifications`      -> Notifications, Badges, Digitally Signed Broadcasts
 * - `/api/v1/audit`              -> Immutable Audit Trail & Access Logs
 * - `/api/v1/analytics`          -> Institutional Telemetry & User Dashboard KPIs
 * - `/api/v1/system`             -> System Health Telemetry & Global Settings
 * - `/api/v1/ai`                 -> AI OCR Extraction, Classifier, Summarizer, Chat
 * - `/api/v1/automation`         -> Unattended RPA Engine Control Plane
 * ============================================================================
 */

import { Router } from 'express';
import authRoutes from './auth.routes';
import usersRoutes from './users.routes';
import departmentsRoutes from './departments.routes';
import documentsRoutes from './documents.routes';
import { categoriesRouter, tagsRouter } from './categories.routes';
import notificationsRoutes from './notifications.routes';
import auditRoutes from './audit.routes';
import analyticsRoutes from './analytics.routes';
import systemRoutes from './system.routes';
import liveEventsRoutes from './live.routes';
import aiRoutes from './ai.routes';
import requestsRoutes from './requests.routes';
import { workflowsRouter, approvalsRouter } from './workflows.routes';
import { studentRouter, departmentRouter, facultyRouter } from './role-portals.routes';
import automationRoutes from './automation.routes';
import certificatesRoutes from './certificates.routes';
import reportsRoutes from './reports.routes';
import academicRoutes from './academic.routes';
import adminRoutes from './admin.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/departments', departmentsRoutes);
router.use('/documents', documentsRoutes);
router.use('/categories', categoriesRouter);
router.use('/tags', tagsRouter);
router.use('/notifications', notificationsRoutes);
router.use('/audit', auditRoutes);
router.use('/analytics', analyticsRoutes);
// Live stream mounts BEFORE the generic /system router: liveEventsRoutes
// exposes GET '/events' under the /system prefix and non-matching paths
// (/system/health…) fall through to systemRoutes.
router.use('/system', liveEventsRoutes);
router.use('/system', systemRoutes);
router.use('/ai', aiRoutes);
router.use('/requests', requestsRoutes);
router.use('/workflows', workflowsRouter);
router.use('/approvals', approvalsRouter);
router.use('/student', studentRouter);
router.use('/department', departmentRouter);
router.use('/faculty', facultyRouter);
router.use('/automation', automationRoutes);
router.use('/certificates', certificatesRoutes);
router.use('/reports', reportsRoutes);
router.use('/academic', academicRoutes);
router.use('/admin', adminRoutes);
router.use('/student/documents', documentsRoutes);
router.use('/student/notifications', notificationsRoutes);
router.use('/faculty/documents', documentsRoutes);
router.use('/department/documents', documentsRoutes);

export default router;
