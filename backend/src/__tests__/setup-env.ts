/**
 * Jest environment bootstrap.
 *
 * Runs before any test module imports `config` or opens the database. Keeping
 * tests on a dedicated SQLite file prevents `npm test` from reseeding or
 * mutating the live development database while the backend is running.
 */

import path from 'path';

process.env.NODE_ENV = 'test';
process.env.SEED_DEFAULT_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'Password@123';
// Keep the human-approval tests deterministic even when the developer's local
// .env enables unattended approval for the running application.
process.env.AUTO_APPROVAL_ENABLED = 'false';
process.env.AUTO_APPROVE_DEMO = 'false';
process.env.DATABASE_PATH =
  process.env.DATABASE_PATH || path.join(__dirname, '..', '..', 'data', 'iudwas.test.db');
process.env.UPLOAD_DIR =
  process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads', '__test__');
