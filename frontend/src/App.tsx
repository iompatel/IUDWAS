import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { UserRole } from './types';
import { useAuth } from './context/AuthContext';
import { AppLayout } from './components/layout/AppLayout';
import { LoadingSpinner } from './components/ui/LoadingSpinner';

import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/ForgotPasswordPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { AIAssistantPage } from './pages/AIAssistantPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { NotFoundPage } from './pages/NotFoundPage';

import { StudentDashboardPage } from './pages/student/StudentDashboardPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { NewRequestPage } from './pages/student/NewRequestPage';
import { DepartmentDashboardPage } from './pages/department/DepartmentDashboardPage';
import { FacultyDashboardPage } from './pages/faculty/FacultyDashboardPage';
import { LeaveManagementPage } from './pages/faculty/LeaveManagementPage';
import { RequestsPage, RequestDetailPage } from './pages/requests/RequestsPage';

import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminDepartmentsPage } from './pages/admin/AdminDepartmentsPage';
import { AdminDocumentsPage } from './pages/admin/AdminDocumentsPage';
import { AdminCategoriesTagsPage } from './pages/admin/AdminCategoriesTagsPage';
import { AdminAuditPage } from './pages/admin/AdminAuditPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AcademicManagementPage } from './pages/admin/AcademicManagementPage';
import { AutomationCenterPage } from './pages/admin/AutomationCenterPage';
import { ReportsPage } from './pages/admin/ReportsPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-apple-bg-light dark:bg-apple-bg-dark"><LoadingSpinner message="Signing in..." size="lg" /></div>;
  return user ? <>{children}</> : <Navigate to="/login" replace />;
};

const RoleGuard: React.FC<{ allowedRoles: UserRole[]; children: React.ReactNode }> = ({ allowedRoles, children }) => {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner message="Verifying role and department access..." />;
  return user && allowedRoles.includes(user.role) ? <>{children}</> : <Navigate to="/unauthorized" replace />;
};

const RoleDashboardRedirect: React.FC = () => {
  const { user } = useAuth();
  const destination: Record<UserRole, string> = {
    SUPER_ADMIN: '/admin/dashboard',
    DEPT_ADMIN: '/department/dashboard',
    FACULTY: '/faculty/dashboard',
    STUDENT: '/student/dashboard',
  };
  return <Navigate to={user ? destination[user.role] : '/login'} replace />;
};

const Guard: React.FC<{ roles: UserRole[]; children: React.ReactNode }> = ({ roles, children }) => <RoleGuard allowedRoles={roles}>{children}</RoleGuard>;

export const App: React.FC = () => (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />

    <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
      <Route index element={<RoleDashboardRedirect />} />
      <Route path="dashboard" element={<RoleDashboardRedirect />} />
      <Route path="unauthorized" element={<UnauthorizedPage />} />
      <Route path="documents" element={<DocumentsPage />} />
      <Route path="ai-assistant" element={<AIAssistantPage />} />
      <Route path="notifications" element={<NotificationsPage />} />

      {/* Student services */}
      <Route path="student/dashboard" element={<Guard roles={['STUDENT']}><StudentDashboardPage /></Guard>} />
      <Route path="student/profile" element={<Guard roles={['STUDENT']}><StudentProfilePage /></Guard>} />
      <Route path="student/requests" element={<Guard roles={['STUDENT']}><RequestsPage /></Guard>} />
      <Route path="student/requests/:id" element={<Guard roles={['STUDENT']}><RequestDetailPage /></Guard>} />
      <Route path="student/new-request" element={<Guard roles={['STUDENT']}><NewRequestPage /></Guard>} />
      <Route path="student/track-request" element={<Guard roles={['STUDENT']}><RequestsPage /></Guard>} />
      <Route path="student/documents" element={<Guard roles={['STUDENT']}><DocumentsPage /></Guard>} />

      {/* Department administration */}
      <Route path="department/dashboard" element={<Guard roles={['DEPT_ADMIN']}><DepartmentDashboardPage /></Guard>} />
      <Route path="department/requests" element={<Guard roles={['DEPT_ADMIN']}><RequestsPage /></Guard>} />
      <Route path="department/requests/:id" element={<Guard roles={['DEPT_ADMIN']}><RequestDetailPage /></Guard>} />
      <Route path="department/verification" element={<Guard roles={['DEPT_ADMIN']}><RequestsPage defaultStatus="PENDING_DEPT_REVIEW" /></Guard>} />
      <Route path="department/approvals" element={<Guard roles={['DEPT_ADMIN']}><RequestsPage defaultStatus="PENDING_APPROVAL" /></Guard>} />
      <Route path="department/students" element={<Guard roles={['DEPT_ADMIN']}><AcademicManagementPage initialTab="students" /></Guard>} />
      <Route path="department/faculty" element={<Guard roles={['DEPT_ADMIN']}><AcademicManagementPage initialTab="faculty" /></Guard>} />
      <Route path="department/leave" element={<Guard roles={['DEPT_ADMIN']}><LeaveManagementPage /></Guard>} />
      <Route path="department/reports" element={<Guard roles={['DEPT_ADMIN']}><ReportsPage /></Guard>} />
      <Route path="department/documents" element={<Guard roles={['DEPT_ADMIN']}><DocumentsPage /></Guard>} />

      {/* Faculty workspace */}
      <Route path="faculty/dashboard" element={<Guard roles={['FACULTY']}><FacultyDashboardPage /></Guard>} />
      <Route path="faculty/requests" element={<Guard roles={['FACULTY']}><RequestsPage /></Guard>} />
      <Route path="faculty/requests/:id" element={<Guard roles={['FACULTY']}><RequestDetailPage /></Guard>} />
      <Route path="faculty/approvals" element={<Guard roles={['FACULTY']}><RequestsPage defaultStatus="PENDING_APPROVAL" /></Guard>} />
      <Route path="faculty/leave" element={<Guard roles={['FACULTY']}><LeaveManagementPage /></Guard>} />
      <Route path="faculty/documents" element={<Guard roles={['FACULTY']}><DocumentsPage /></Guard>} />

      {/* Super Admin administration routes */}
      <Route path="admin" element={<Navigate to="/admin/dashboard" replace />} />
      <Route path="admin/dashboard" element={<Guard roles={['SUPER_ADMIN']}><AdminDashboardPage /></Guard>} />
      <Route path="admin/users" element={<Guard roles={['SUPER_ADMIN']}><AdminUsersPage /></Guard>} />
      <Route path="admin/departments" element={<Guard roles={['SUPER_ADMIN']}><AdminDepartmentsPage /></Guard>} />
      <Route path="admin/academic" element={<Guard roles={['SUPER_ADMIN']}><AcademicManagementPage /></Guard>} />
      <Route path="admin/documents" element={<Guard roles={['SUPER_ADMIN']}><AdminDocumentsPage /></Guard>} />
      <Route path="admin/categories-tags" element={<Guard roles={['SUPER_ADMIN']}><AdminCategoriesTagsPage /></Guard>} />
      <Route path="admin/workflows" element={<Guard roles={['SUPER_ADMIN']}><RequestsPage /></Guard>} />
      <Route path="admin/workflows/:id" element={<Guard roles={['SUPER_ADMIN']}><RequestDetailPage /></Guard>} />
      <Route path="admin/automation" element={<Guard roles={['SUPER_ADMIN']}><AutomationCenterPage /></Guard>} />
      <Route path="admin/reports" element={<Guard roles={['SUPER_ADMIN']}><ReportsPage /></Guard>} />
      <Route path="admin/audit" element={<Guard roles={['SUPER_ADMIN']}><AdminAuditPage /></Guard>} />
      <Route path="admin/audit-logs" element={<Guard roles={['SUPER_ADMIN']}><AdminAuditPage /></Guard>} />
      <Route path="admin/settings" element={<Guard roles={['SUPER_ADMIN']}><AdminSettingsPage /></Guard>} />

      <Route path="*" element={<NotFoundPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes>
);

export default App;
