/** Granular permissions for institution staff. Shared by the admin UI and the server checks. */
export const SCHOOL_PERMISSIONS = {
  manage_students: 'Add, import, edit and deactivate students',
  manage_teachers: 'Invite teachers and change their permissions',
  manage_departments: 'Create and edit departments',
  manage_classes: 'Manage every class and batch',
  manage_own_classes: 'Create classes and manage the ones they teach',
  view_all_students: 'See every student in the institution',
  create_question_banks: 'Create private question banks and collections',
  author_questions: 'Write and edit institution questions',
  publish_questions: 'Approve and publish institution questions',
  create_assessments: 'Create assessments',
  assign_assessments: 'Assign and schedule assessments',
  mark_submissions: 'Mark submissions and give feedback',
  release_results: 'Release results to students',
  view_reports: 'View reports for their classes',
  view_all_reports: 'View institution-wide reports',
  export_reports: 'Download reports',
} as const

export type SchoolPermission = keyof typeof SCHOOL_PERMISSIONS
export const ALL_PERMISSIONS = Object.keys(SCHOOL_PERMISSIONS) as SchoolPermission[]

export const ROLE_DEFAULTS: Record<'institution_admin' | 'department_head' | 'teacher' | 'student', SchoolPermission[]> = {
  institution_admin: ALL_PERMISSIONS,
  department_head: [
    'manage_classes', 'manage_own_classes', 'view_all_students', 'create_question_banks', 'author_questions', 'publish_questions',
    'create_assessments', 'assign_assessments', 'mark_submissions', 'release_results', 'view_reports', 'view_all_reports', 'export_reports',
  ],
  teacher: [
    'manage_own_classes', 'create_question_banks', 'author_questions', 'create_assessments', 'assign_assessments',
    'mark_submissions', 'release_results', 'view_reports', 'export_reports',
  ],
  student: [],
}

/** Effective permissions: admins always have everything; others use their custom list or the role default. */
export function effectivePermissions(role: keyof typeof ROLE_DEFAULTS, custom: string[] | null | undefined): Set<SchoolPermission> {
  if (role === 'institution_admin') return new Set(ALL_PERMISSIONS)
  if (!custom) return new Set(ROLE_DEFAULTS[role])
  return new Set(custom.filter((p): p is SchoolPermission => p in SCHOOL_PERMISSIONS))
}
