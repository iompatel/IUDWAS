/**
 * ============================================================================
 * MODULE: Institutional Database Seeder (seed.ts)
 * ============================================================================
 * 
 * ROLE & PURPOSE:
 * Populates the SQLite database with institutional demo entities, role accounts,
 * academic departments, document categories, document records with version
 * histories, OCR text, and audit logs.
 * 
 * WHAT THIS MODULE DOES:
 * 1. Runs within a single atomic SQLite transaction (`db.transaction`).
 * 2. Cleans existing records in reverse foreign-key dependency order.
 * 3. Seeds core university departments (CSE, ECE, SBE, Registrar).
 * 4. Generates bcrypt-hashed user accounts with varying roles:
 *    - Super Admin: `admin@iudwas.edu`
 *    - Dept Admin: `deptadmin.cs@iudwas.edu`, `deptadmin.ece@iudwas.edu`
 *    - Faculty: `faculty.smith@iudwas.edu`, `faculty.turing@iudwas.edu`
 *    - Student: `student.alex@iudwas.edu`, `student.sarah@iudwas.edu`
 * 5. Seeds document categories (Course Exemption, Research Grant, Grade Appeal, Syllabus)
 *    and searchable metadata tags.
 * 6. Creates initial sample documents, sample PDF binaries, versions, and audit trails.
 * ============================================================================
 */

import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import { getDatabase } from './database';
import { logger } from '../utils/logger';
import { config } from '../config';

export function seedDatabase(): void {
  const db = getDatabase();

  logger.info('Starting database seeding...');

  // Ensure uploads directory exists with dummy files
  if (!fs.existsSync(config.uploadDir)) {
    fs.mkdirSync(config.uploadDir, { recursive: true });
  }

  // Helper transaction
  const runSeed = db.transaction(() => {
    // Clear existing data in reverse FK order
    db.exec(`
      DELETE FROM bot_runs;
      DELETE FROM automation_jobs;
      DELETE FROM generated_documents;
      DELETE FROM approval_history;
      DELETE FROM approval_steps;
      DELETE FROM workflow_instances;
      DELETE FROM request_documents;
      DELETE FROM document_requests;
      DELETE FROM leave_requests;
      DELETE FROM document_templates;
      DELETE FROM automation_bots;
      DELETE FROM audit_logs;
      DELETE FROM notifications;
      DELETE FROM document_tags;
      DELETE FROM document_shares;
      DELETE FROM document_versions;
      DELETE FROM documents;
      DELETE FROM tags;
      DELETE FROM doc_categories;
      DELETE FROM students;
      DELETE FROM faculty;
      DELETE FROM courses;
      DELETE FROM document_types;
      DELETE FROM refresh_tokens;
      DELETE FROM users;
      DELETE FROM departments;
      DELETE FROM system_settings;
    `);

    // 1. Insert Departments
    const deptCS = uuidv4();
    const deptEE = uuidv4();
    const deptBUS = uuidv4();
    const deptREG = uuidv4();

    const insertDept = db.prepare(`
      INSERT INTO departments (department_id, name, code, is_active, created_at)
      VALUES (?, ?, ?, 1, datetime('now'))
    `);

    insertDept.run(deptCS, 'Computer Science & Engineering', 'CSE');
    insertDept.run(deptEE, 'Electrical & Computer Engineering', 'ECE');
    insertDept.run(deptBUS, 'School of Business & Economics', 'SBE');
    insertDept.run(deptREG, 'Office of the University Registrar', 'REG');

    // 2. Insert Users
    const defaultSeedPassword = process.env.SEED_DEFAULT_PASSWORD;
    if (!defaultSeedPassword) {
      throw new Error('SEED_DEFAULT_PASSWORD must be provided through the environment before seeding demo accounts.');
    }
    const passwordHash = bcrypt.hashSync(defaultSeedPassword, 10);

    const userAdmin = uuidv4();
    const userDeptAdminCS = uuidv4();
    const userDeptAdminEE = uuidv4();
    const userFacultySmith = uuidv4();
    const userFacultyChen = uuidv4();
    const userStudentAlex = uuidv4();
    const userStudentMaria = uuidv4();

    const insertUser = db.prepare(`
      INSERT INTO users (user_id, email, password_hash, full_name, role, department_id, employee_id, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, datetime('now'), datetime('now'))
    `);

    insertUser.run(userAdmin, 'admin@iudwas.edu', passwordHash, 'Dr. Victoria Vance (Super Admin)', 'SUPER_ADMIN', deptREG, 'EMP-0001');
    insertUser.run(userDeptAdminCS, 'deptadmin.cs@iudwas.edu', passwordHash, 'Prof. Alan Turing (CS Chair)', 'DEPT_ADMIN', deptCS, 'EMP-0010');
    insertUser.run(userDeptAdminEE, 'deptadmin.ee@iudwas.edu', passwordHash, 'Prof. Nikola Tesla (EE Chair)', 'DEPT_ADMIN', deptEE, 'EMP-0020');
    insertUser.run(userFacultySmith, 'faculty.smith@iudwas.edu', passwordHash, 'Dr. John Smith', 'FACULTY', deptCS, 'EMP-0105');
    insertUser.run(userFacultyChen, 'faculty.chen@iudwas.edu', passwordHash, 'Dr. Li Chen', 'FACULTY', deptEE, 'EMP-0108');
    insertUser.run(userStudentAlex, 'student.alex@iudwas.edu', passwordHash, 'Alex Rivera', 'STUDENT', deptCS, 'STU-2026-0042');
    insertUser.run(userStudentMaria, 'student.maria@iudwas.edu', passwordHash, 'Maria Rodriguez', 'STUDENT', deptCS, 'STU-2026-0089');

    // Update Dept heads
    db.prepare(`UPDATE departments SET head_user_id = ? WHERE department_id = ?`).run(userDeptAdminCS, deptCS);
    db.prepare(`UPDATE departments SET head_user_id = ? WHERE department_id = ?`).run(userDeptAdminEE, deptEE);

    // 3. Courses and role-specific academic profiles
    const courseCSE = uuidv4();
    const courseECE = uuidv4();
    const courseMBA = uuidv4();
    const insertCourse = db.prepare(`
      INSERT INTO courses (course_id, name, code, department_id, duration_years)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertCourse.run(courseCSE, 'Bachelor of Technology in Computer Science', 'BTECH-CSE', deptCS, 4);
    insertCourse.run(courseECE, 'Bachelor of Technology in Electronics', 'BTECH-ECE', deptEE, 4);
    insertCourse.run(courseMBA, 'Master of Business Administration', 'MBA', deptBUS, 2);

    const insertStudent = db.prepare(`
      INSERT INTO students (student_id, user_id, enrollment_number, department_id, course_id, semester, academic_year)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertStudent.run(uuidv4(), userStudentAlex, 'STU-2026-0042', deptCS, courseCSE, 5, '2026-27');
    insertStudent.run(uuidv4(), userStudentMaria, 'STU-2026-0089', deptCS, courseCSE, 3, '2026-27');

    const insertFaculty = db.prepare(`
      INSERT INTO faculty (faculty_id, user_id, employee_id, department_id, designation)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertFaculty.run(uuidv4(), userFacultySmith, 'EMP-0105', deptCS, 'Associate Professor');
    insertFaculty.run(uuidv4(), userFacultyChen, 'EMP-0108', deptEE, 'Assistant Professor');

    // 4. Requestable document types and certificate templates
    const typeBonafide = uuidv4();
    const typeTranscript = uuidv4();
    const typeCharacter = uuidv4();
    const typeEnrollment = uuidv4();
    const typeIdentity = uuidv4();
    const typeOther = uuidv4();
    const insertType = db.prepare(`
      INSERT INTO document_types (type_id, name, code, description, requires_approval, requires_document, sla_days)
      VALUES (?, ?, ?, ?, 1, 1, ?)
    `);
    insertType.run(typeBonafide, 'Bonafide Certificate', 'BONAFIDE', 'Official proof of current university enrollment.', 3);
    insertType.run(typeTranscript, 'Academic Transcript', 'TRANSCRIPT', 'Certified academic grade record.', 7);
    insertType.run(typeCharacter, 'Character Certificate', 'CHARACTER', 'Official conduct and character certificate.', 5);
    insertType.run(typeEnrollment, 'Enrollment Proof', 'ENROLLMENT_PROOF', 'Supporting enrollment or admission proof.', 3);
    insertType.run(typeIdentity, 'Student Identity', 'IDENTITY', 'Student identity documentation.', 3);
    insertType.run(typeOther, 'Other University Document', 'OTHER', 'Other approved document service.', 5);

    db.prepare(`
      INSERT INTO document_templates (template_id, name, code, document_type_id, body_template)
      VALUES (?, 'Standard Bonafide Certificate', 'BONAFIDE_STANDARD', ?, ?)
    `).run(uuidv4(), typeBonafide, 'This is to certify that {{student_name}} is a bona fide student of {{university_name}}.');

    // 5. Categories
    const catTranscript = uuidv4();
    const catThesis = uuidv4();
    const catLeave = uuidv4();
    const catGrant = uuidv4();
    const catExemption = uuidv4();
    const catCert = uuidv4();

    const insertCat = db.prepare(`
      INSERT INTO doc_categories (category_id, name, code, color, is_active, created_at)
      VALUES (?, ?, ?, ?, 1, datetime('now'))
    `);

    insertCat.run(catTranscript, 'Academic Transcript', 'TRANSCRIPT', '#007AFF');
    insertCat.run(catThesis, 'Thesis & Dissertation', 'THESIS', '#5856D6');
    insertCat.run(catLeave, 'Leave Application', 'LEAVE', '#FF9500');
    insertCat.run(catGrant, 'Research Grant Proposal', 'GRANT', '#34C759');
    insertCat.run(catExemption, 'Course Exemption Request', 'EXEMPTION', '#AF52DE');
    insertCat.run(catCert, 'Official Certificate', 'CERTIFICATE', '#30B0C7');

    // 4. Tags
    const tagUrgent = uuidv4();
    const tagConfidential = uuidv4();
    const tagFall2026 = uuidv4();
    const tagAccredited = uuidv4();
    const tagVerified = uuidv4();
    const tagReview = uuidv4();

    const insertTag = db.prepare(`
      INSERT INTO tags (tag_id, name, color, created_at)
      VALUES (?, ?, ?, datetime('now'))
    `);

    insertTag.run(tagUrgent, 'Urgent', '#FF3B30');
    insertTag.run(tagConfidential, 'Confidential', '#5856D6');
    insertTag.run(tagFall2026, 'Fall 2026', '#007AFF');
    insertTag.run(tagAccredited, 'Accredited', '#34C759');
    insertTag.run(tagVerified, 'Verified', '#30B0C7');
    insertTag.run(tagReview, 'Review Needed', '#FF9500');

    // 5. Sample Documents
    const doc1 = uuidv4();
    const doc2 = uuidv4();
    const doc3 = uuidv4();

    // Create dummy sample file in uploads
    const sampleFilePath1 = path.join(config.uploadDir, `doc-${doc1}.pdf`);
    const sampleFilePath2 = path.join(config.uploadDir, `doc-${doc2}.pdf`);
    const sampleFilePath3 = path.join(config.uploadDir, `doc-${doc3}.pdf`);

    fs.writeFileSync(sampleFilePath1, '%PDF-1.4 Mock University Document - Course Exemption Syllabus and Transcripts');
    fs.writeFileSync(sampleFilePath2, '%PDF-1.4 Sample University Document - Neural Network Quantum Computing Grant');
    fs.writeFileSync(sampleFilePath3, '%PDF-1.4 Mock University Document - Official Academic Record 2026');

    const insertDoc = db.prepare(`
      INSERT INTO documents (
        document_id, title, file_path, file_name, file_type, file_size, mime_type,
        uploaded_by, department_id, category_id, ocr_text, is_confidential, version,
        status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `);

    insertDoc.run(
      doc1,
      'CS402 Advanced Distributed Systems - Exemption Request.pdf',
      sampleFilePath1,
      'CS402_Exemption_Alex_Rivera.pdf',
      'pdf',
      425890,
      'application/pdf',
      userStudentAlex,
      deptCS,
      catExemption,
      'STATE UNIVERSITY TRANSCRIPT EVALUATION\nStudent: Alex Rivera\nID: STU-2026-0042\nTarget Course: CS-402 Distributed Systems\nPrior Course: CS-380 Cloud Architecture (Grade: A, Credits: 4.0)\nSyllabus comparison: 92% overlap covering Paxos, Raft consensus, vector clocks, and distributed transactions.\nRequested Action: Course Exemption Waiver.',
      0,
      1,
      'active'
    );

    insertDoc.run(
      doc2,
      'Quantum-Classical Hybrid Neural Computing Research Grant.pdf',
      sampleFilePath2,
      'Quantum_Neural_Grant_2026.pdf',
      'pdf',
      1280400,
      'application/pdf',
      userFacultySmith,
      deptCS,
      catGrant,
      'INSTITUTIONAL RESEARCH GRANT PROPOSAL\nPrincipal Investigator: Dr. John Smith\nCo-PI: Dr. Li Chen\nDepartment: Computer Science & Engineering\nRequested Budget: $45,000\nProject Title: Scalable Fault-Tolerant Distributed Consensus in Quantum-Classical Co-processors\nExecutive Summary: This research establishes novel compilation techniques for stateful quantum workflows.',
      1,
      1,
      'active'
    );

    insertDoc.run(
      doc3,
      'Official Academic Transcript - Fall 2026 Final.pdf',
      sampleFilePath3,
      'Official_Transcript_Maria_Rodriguez.pdf',
      'pdf',
      312450,
      'application/pdf',
      userStudentMaria,
      deptCS,
      catTranscript,
      'UNIVERSITY REGISTRAR SEALED TRANSCRIPT\nStudent Name: Maria Rodriguez\nCumulative GPA: 3.94 / 4.00\nMajor: Computer Science\nStatus: Good Academic Standing\nCompleted Credits: 96\nDean List Honors: Fall 2024, Spring 2025, Fall 2025.',
      0,
      1,
      'active'
    );

    // Document versions
    const insertVersion = db.prepare(`
      INSERT INTO document_versions (version_id, document_id, version_number, file_path, file_name, file_size, uploaded_by, change_description, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);
    insertVersion.run(uuidv4(), doc1, 1, sampleFilePath1, 'CS402_Exemption_Alex_Rivera.pdf', 425890, userStudentAlex, 'Initial submission with prior university transcripts');
    insertVersion.run(uuidv4(), doc2, 1, sampleFilePath2, 'Quantum_Neural_Grant_2026.pdf', 1280400, userFacultySmith, 'Initial research proposal draft');
    insertVersion.run(uuidv4(), doc3, 1, sampleFilePath3, 'Official_Transcript_Maria_Rodriguez.pdf', 312450, userStudentMaria, 'Certified transcript issued by Registrar');

    // Document tags
    const insertDocTag = db.prepare(`INSERT INTO document_tags (document_id, tag_id) VALUES (?, ?)`);
    insertDocTag.run(doc1, tagUrgent);
    insertDocTag.run(doc1, tagFall2026);
    insertDocTag.run(doc2, tagConfidential);
    insertDocTag.run(doc2, tagReview);
    insertDocTag.run(doc3, tagVerified);
    insertDocTag.run(doc3, tagAccredited);

    // 6. Notifications
    const insertNotif = db.prepare(`
      INSERT INTO notifications (notification_id, user_id, type, title, message, is_read, related_resource_type, related_resource_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    insertNotif.run(
      uuidv4(),
      userStudentAlex,
      'in_app',
      'Welcome to IUDWAS',
      'Your university document portal is ready. Upload your first document to get started.',
      0,
      'system',
      null
    );

    insertNotif.run(
      uuidv4(),
      userFacultySmith,
      'in_app',
      'New Document Uploaded',
      'A new research grant proposal has been uploaded to the system.',
      0,
      'document',
      doc2
    );

    // 7. Initial Audit Logs
    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (log_id, user_id, action, resource_type, resource_id, ip_address, user_agent, metadata, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    insertAudit.run(uuidv4(), userAdmin, 'SYSTEM_SEED', 'SYSTEM', null, '127.0.0.1', 'IUDWAS Seed Runner 1.0', JSON.stringify({ note: 'Initial system bootstrap and security verification' }));
    insertAudit.run(uuidv4(), userStudentAlex, 'DOCUMENT_UPLOAD', 'DOCUMENT', doc1, '127.0.0.1', 'Mozilla/5.0 Apple-WebKit', JSON.stringify({ file_name: 'CS402_Exemption_Alex_Rivera.pdf', size: 425890 }));

    // 8. System Settings
    const insertSetting = db.prepare(`
      INSERT INTO system_settings (key, value, description, updated_at)
      VALUES (?, ?, ?, datetime('now'))
    `);

    insertSetting.run('system_name', 'IUDWAS University Portal', 'Platform Title');
    insertSetting.run('max_upload_size_mb', '50', 'Maximum document upload size in megabytes');
    insertSetting.run('ocr_engine_enabled', 'true', 'Enable automatic optical character recognition on document upload');
    insertSetting.run('maintenance_mode', 'false', 'Disable non-admin access for maintenance');
  });

  runSeed();
  logger.info('Database seeded successfully with users, departments, documents, and audit trails.');
}

// If run directly via CLI
if (require.main === module) {
  seedDatabase();
}
