import type { MaterialIcons } from '@expo/vector-icons';

import type { User } from '@/lib/types';

// The role names EXACTLY as the server stores them (backend/core/models.py, class Role).
// One wrong letter here and the Manage tab would never show, so they are written once, here.
export const ROLES = {
  student: 'Student',
  familyAdmin: 'FamilyAdmin',
  serviceAdmin: 'ServiceAdmin',
  superAdmin: 'SuperAdmin',
  qaCounselor: 'QACounselor',
  qaModerator: 'QAModerator',
  courseCoordinator: 'CourseCoordinator',
  eventManager: 'EventManager',
} as const;

// The roles that get tools in the Manage tab (FamilyAdmin joined in Phase 6 of MOBILE_PARITY_PLAN.md).
export const STAFF_ROLES: readonly string[] = [
  ROLES.superAdmin,
  ROLES.familyAdmin,
  ROLES.eventManager,
  ROLES.serviceAdmin,
  ROLES.courseCoordinator,
  ROLES.qaModerator,
  ROLES.qaCounselor,
];

export function hasRole(user: User | null, role: string): boolean {
  return !!user && user.roles.includes(role);
}

// True when the person holds at least one role that has tools in the Manage tab.
export function isStaff(user: User | null): boolean {
  return !!user && user.roles.some((role) => STAFF_ROLES.includes(role));
}

// The staff roles this person holds, in the order of STAFF_ROLES.
export function staffRoles(user: User | null): string[] {
  return STAFF_ROLES.filter((role) => hasRole(user, role));
}

// One block of the Manage home. `label` is a translation key.
export type ManageSection = {
  key: string;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  roles: readonly string[]; // who sees it
  step: string; // the plan step that builds it
  href?: string; // where the card opens; without it the card says "coming soon"
};

export const MANAGE_SECTIONS: ManageSection[] = [
  {
    key: 'event-attendance',
    label: 'mng_sec_event_attendance',
    icon: 'qr-code-scanner',
    roles: [ROLES.eventManager, ROLES.serviceAdmin, ROLES.superAdmin],
    step: 'R2',
    href: '/manage/events',
  },
  {
    key: 'events',
    label: 'mng_sec_events',
    icon: 'event',
    roles: [ROLES.eventManager, ROLES.superAdmin],
    step: 'P2',
    href: '/manage/event-list',
  },
  {
    key: 'group',
    label: 'mng_sec_group',
    icon: 'diversity-3',
    roles: [ROLES.serviceAdmin],
    step: 'P3',
    href: '/manage/group',
  },
  {
    key: 'class-attendance',
    label: 'mng_sec_class_attendance',
    icon: 'fact-check',
    roles: [ROLES.courseCoordinator, ROLES.superAdmin],
    step: 'R3',
    href: '/manage/courses',
  },
  {
    key: 'overview',
    label: 'mng_sec_overview',
    icon: 'dashboard',
    roles: [ROLES.superAdmin],
    step: 'R4',
    href: '/manage/overview',
  },
  {
    key: 'users',
    label: 'adm_users_title',
    icon: 'manage-accounts',
    roles: [ROLES.superAdmin],
    step: 'P5',
    href: '/manage/users',
  },
  {
    key: 'groups-admin',
    label: 'grp_admin_title',
    icon: 'diversity-3',
    roles: [ROLES.superAdmin],
    step: 'P5',
    href: '/manage/groups-admin',
  },
  {
    key: 'courses-admin',
    label: 'crs_title',
    icon: 'menu-book',
    roles: [ROLES.superAdmin],
    step: 'P5',
    href: '/manage/courses-admin',
  },
  {
    key: 'register',
    label: 'mng_sec_register',
    icon: 'person-add',
    roles: [ROLES.superAdmin],
    step: 'P5',
    href: '/manage/register',
  },
  {
    key: 'qa-admin',
    label: 'adm_qa_title',
    icon: 'support-agent',
    roles: [ROLES.superAdmin],
    step: 'P5',
    href: '/manage/qa-admin',
  },
  {
    key: 'donations-admin',
    label: 'don_title',
    icon: 'volunteer-activism',
    roles: [ROLES.superAdmin],
    step: 'P5',
    href: '/manage/donations-admin',
  },
  {
    key: 'messages',
    label: 'adm_messages_title',
    icon: 'sms',
    roles: [ROLES.superAdmin],
    step: 'P5',
    href: '/manage/messages',
  },
  {
    key: 'sub-admins',
    label: 'adm_sub_title',
    icon: 'admin-panel-settings',
    roles: [ROLES.superAdmin],
    step: 'P5',
    href: '/manage/sub-admins',
  },
  {
    key: 'exports',
    label: 'adm_exports_title',
    icon: 'file-download',
    roles: [ROLES.superAdmin],
    step: 'P5',
    href: '/manage/exports',
  },
  {
    key: 'departments',
    label: 'dep_title',
    icon: 'account-balance',
    roles: [ROLES.superAdmin],
    step: 'P5',
    href: '/manage/departments',
  },
  {
    key: 'academic-year',
    label: 'ay_title',
    icon: 'school',
    roles: [ROLES.superAdmin],
    step: 'P5',
    href: '/manage/academic-year',
  },
  {
    key: 'email-status',
    label: 'mng_sec_email',
    icon: 'mail',
    roles: [ROLES.superAdmin],
    step: 'R4',
    href: '/manage/email',
  },
  {
    key: 'questions',
    label: 'mng_sec_questions',
    icon: 'question-answer',
    roles: [ROLES.qaModerator, ROLES.qaCounselor],
    step: 'R5',
    href: '/manage/questions',
  },
  {
    key: 'families',
    label: 'mng_sec_families',
    icon: 'groups',
    roles: [ROLES.familyAdmin, ROLES.superAdmin],
    step: 'P6',
    href: '/manage/families',
  },
];

// The sections this person may see: a section is shown when they hold ANY of its roles.
export function sectionsFor(user: User | null): ManageSection[] {
  return MANAGE_SECTIONS.filter((section) => section.roles.some((role) => hasRole(user, role)));
}
