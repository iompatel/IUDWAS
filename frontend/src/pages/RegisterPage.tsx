import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { Department } from '../types';
import { AuthShell } from '../components/layout/AuthShell';
import { AppleInput } from '../components/ui/AppleInput';
import { AppleSelect } from '../components/ui/AppleSelect';
import { AppleButton } from '../components/ui/AppleButton';
import { User, Mail, Lock, IdCard } from 'lucide-react';

export const RegisterPage: React.FC = () => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const role = 'STUDENT';
  const [departmentId, setDepartmentId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(false);

  const { register, user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  useEffect(() => {
    api.departments.publicList().then((res) => setDepartments(res.data)).catch(() => {});
  }, []);

  const handleRegister = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !email || !password || !departmentId || !employeeId) {
      showToast('warning', 'Missing fields', 'Complete every required field to create your account.');
      return;
    }
    if (password.length < 6) {
      showToast('warning', 'Password too short', 'Use at least 6 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('warning', 'Invalid email', 'Enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      await register({
        full_name: fullName,
        email,
        password,
        role,
        department_id: departmentId || undefined,
        employee_id: employeeId || undefined,
      });
      showToast('success', 'Account created', 'Welcome to IUDWAS.');
      navigate('/dashboard');
    } catch (err: any) {
      showToast('error', 'Registration failed', err.message);
    } finally {
      setLoading(false);
    }
  }, [fullName, email, password, role, departmentId, employeeId, register, showToast, navigate]);

  return (
    <AuthShell
      title="Create your account"
      description="Student registration is open. Department and faculty accounts are provisioned by a university administrator."
      footer={
        <p className="pb-2 text-center text-[12px] text-[color:var(--label-tertiary)]">
          © {new Date().getFullYear()} IUDWAS · University document service
        </p>
      }
    >
      <form onSubmit={handleRegister} className="space-y-4">
        <AppleInput
          label="Full name"
          placeholder="Jane Doe"
          icon={<User className="h-[18px] w-[18px]" />}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
          autoComplete="name"
          autoFocus
        />

        <AppleInput
          label="University email"
          type="email"
          placeholder="name@iudwas.edu"
          icon={<Mail className="h-[18px] w-[18px]" />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />

        <AppleInput
          label="Password"
          type="password"
          placeholder="At least 6 characters"
          icon={<Lock className="h-[18px] w-[18px]" />}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="new-password"
          hint="Use at least 6 characters."
        />

        <AppleSelect
          label="Department"
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          required
        >
          <option value="">Select your department</option>
          {departments.map((d) => (
            <option key={d.department_id} value={d.department_id}>
              {d.name} ({d.code})
            </option>
          ))}
        </AppleSelect>

        <AppleInput
          label="Enrollment number"
          placeholder="STU-2026-0099"
          icon={<IdCard className="h-[18px] w-[18px]" />}
          value={employeeId}
          onChange={(e) => setEmployeeId(e.target.value)}
          autoComplete="username"
          required
        />

        <AppleButton
          type="submit"
          variant="primary"
          size="lg"
          className="mt-2 w-full"
          loading={loading}
          disabled={loading}
        >
          Create account
        </AppleButton>
      </form>

      <p className="mt-6 rounded-xl border border-[color:var(--separator)] bg-[color:var(--fill)] px-3.5 py-3 text-[11px] leading-relaxed text-[color:var(--label-secondary)]">
        Public registration creates student accounts only. Staff accounts are created by a super administrator and scoped to a department.
      </p>

      <p className="mt-6 text-center text-[13px] text-[color:var(--label-secondary)]">
        Already have an account?{' '}
        <Link
          to="/login"
          className="rounded-md font-semibold text-apple-blue transition-colors hover:text-apple-blue-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue/40"
        >
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
};
