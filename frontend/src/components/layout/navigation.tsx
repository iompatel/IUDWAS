import React from 'react';
import {
  Activity, Award, Bell, Bot, Building2, CalendarDays, FileCheck2, FilePlus2,
  FileText, GraduationCap, History, LayoutDashboard, Settings, Tags,
  UserCircle, UserRoundCheck, Users,
} from 'lucide-react';
import { UserRole } from '../../types';

export interface NavItem {
  to: string;
  label: string;
  shortLabel?: string;
  icon: React.ReactNode;
  end?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

const icon = (Icon: React.ElementType) => <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />;

export const getNavigation = (role?: UserRole): NavGroup[] => {
  const workspace: NavGroup = {
    label: 'Workspace',
    items: [
      { to: '/ai-assistant', label: 'Document Assistant', shortLabel: 'Assistant', icon: icon(Bot) },
      { to: '/notifications', label: 'Notifications', shortLabel: 'Alerts', icon: icon(Bell) },
    ],
  };

  if (role === 'SUPER_ADMIN') {
    return [
      {
        label: 'Overview',
        items: [
          { to: '/admin/dashboard', label: 'Dashboard', icon: icon(LayoutDashboard), end: true },
          { to: '/admin/workflows', label: 'Workflow Monitor', shortLabel: 'Workflows', icon: icon(FileCheck2) },
          { to: '/admin/automation', label: 'Automation', icon: icon(Bot) },
          { to: '/admin/reports', label: 'Reports', icon: icon(Activity) },
        ],
      },
      {
        label: 'University',
        items: [
          { to: '/admin/users', label: 'People & Roles', shortLabel: 'People', icon: icon(Users) },
          { to: '/admin/departments', label: 'Departments', icon: icon(Building2) },
          { to: '/admin/academic', label: 'Academic Directory', shortLabel: 'Academics', icon: icon(GraduationCap) },
          { to: '/admin/documents', label: 'Document Vault', shortLabel: 'Vault', icon: icon(FileText) },
          { to: '/admin/categories-tags', label: 'Categories & Tags', shortLabel: 'Categories', icon: icon(Tags) },
          { to: '/admin/audit-logs', label: 'Audit Trail', shortLabel: 'Audit', icon: icon(History) },
          { to: '/admin/settings', label: 'Settings', icon: icon(Settings) },
        ],
      },
      workspace,
    ];
  }

  if (role === 'DEPT_ADMIN') {
    return [
      {
        label: 'Department',
        items: [
          { to: '/department/dashboard', label: 'Dashboard', icon: icon(LayoutDashboard), end: true },
          { to: '/department/verification', label: 'Verification Queue', shortLabel: 'Verification', icon: icon(FileCheck2) },
          { to: '/department/requests', label: 'All Requests', shortLabel: 'Requests', icon: icon(FileText) },
          { to: '/department/approvals', label: 'Approval Tracking', shortLabel: 'Approvals', icon: icon(Award) },
          { to: '/department/leave', label: 'Faculty Leave', shortLabel: 'Leave', icon: icon(CalendarDays) },
        ],
      },
      {
        label: 'Records',
        items: [
          { to: '/department/students', label: 'Students & Faculty', shortLabel: 'People', icon: icon(GraduationCap) },
          { to: '/department/documents', label: 'Department Documents', shortLabel: 'Documents', icon: icon(FileText) },
          { to: '/department/reports', label: 'Department Reports', shortLabel: 'Reports', icon: icon(Activity) },
        ],
      },
      workspace,
    ];
  }

  if (role === 'FACULTY') {
    return [
      {
        label: 'Faculty',
        items: [
          { to: '/faculty/dashboard', label: 'Dashboard', icon: icon(LayoutDashboard), end: true },
          { to: '/faculty/requests', label: 'Assigned Requests', shortLabel: 'Requests', icon: icon(FileCheck2) },
          { to: '/faculty/approvals', label: 'Pending Approvals', shortLabel: 'Approvals', icon: icon(UserRoundCheck) },
          { to: '/faculty/leave', label: 'Leave', icon: icon(CalendarDays) },
          { to: '/faculty/documents', label: 'Academic Documents', shortLabel: 'Documents', icon: icon(FileText) },
        ],
      },
      workspace,
    ];
  }

  return [
    {
      label: 'Student',
      items: [
        { to: '/student/dashboard', label: 'Dashboard', icon: icon(LayoutDashboard), end: true },
        { to: '/student/new-request', label: 'New Request', shortLabel: 'Request', icon: icon(FilePlus2) },
        { to: '/student/requests', label: 'My Applications', shortLabel: 'Applications', icon: icon(FileCheck2) },
        { to: '/student/documents', label: 'My Documents', shortLabel: 'Documents', icon: icon(FileText) },
        { to: '/student/profile', label: 'Academic Profile', shortLabel: 'Profile', icon: icon(UserCircle) },
      ],
    },
    workspace,
  ];
};

export const getMobileTabs = (role?: UserRole): NavItem[] => {
  const groups = getNavigation(role);
  const all = groups.flatMap((group) => group.items);
  const preferred: Record<UserRole, string[]> = {
    SUPER_ADMIN: ['/admin/dashboard', '/admin/workflows', '/admin/automation', '/admin/documents'],
    DEPT_ADMIN: ['/department/dashboard', '/department/verification', '/department/requests', '/department/reports'],
    FACULTY: ['/faculty/dashboard', '/faculty/requests', '/faculty/approvals', '/faculty/leave'],
    STUDENT: ['/student/dashboard', '/student/new-request', '/student/requests', '/student/documents'],
  };
  const paths = preferred[role || 'STUDENT'];
  return paths
    .map((path) => all.find((item) => item.to === path))
    .filter((item): item is NavItem => Boolean(item));
};
