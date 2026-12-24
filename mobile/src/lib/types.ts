// Types describe the SHAPE of the data the server sends. They exist only while we write code:
// TypeScript uses them to warn us when we misspell a field or forget one.
// They are copied by hand from the backend (core/serializers.py), so keep them in step with it.

// GET /health/
export type HealthResponse = {
  status: string; // "ok"
};

// POST /auth/jwt/create/  (step 5)
export type TokenPair = {
  access: string; // short-lived key, sent with every request
  refresh: string; // long-lived key, used to get a new access key
};

// The account set-up block of the signed-in user (login slips, step 7)
// The state of a login slip's account (null for accounts that never had a slip). See GET /api/account/status/.
export type SetupStatus = {
  pending: boolean; // the set-up is not finished
  expired: boolean; // the slip's days are over
  required: boolean; // every other page is closed until the missing step is done
  needs_name: boolean;
  must_replace_password: boolean;
  days_left: number;
  needs_email: boolean; // still the temporary email of the slip
  needs_password: boolean; // still the password of the slip
};

// GET /auth/users/me/  (step 5)
export type User = {
  id: number;
  username: string;
  email: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  gender: 'M' | 'F' | null;
  roles: string[]; // for example ["Student", "EventManager"]
  setup: SetupStatus | null;
};

// GET /api/student/profiles/me/  (step 7)
export type StudentProfile = {
  id: string;
  user_email: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  gender: string | null;
  profile_image: string | null; // a full web address, or null
  batch_year: number | null; // year of study, 1 to 5
  department: string | null;
  telegram_username: string | null;
  personal_phone: string | null;
  home_address: string | null;
  dorm_block: number | null;
  dorm_room: number | null;
  status: 'IN_CAMPUS' | 'GRADUATED' | string;
  // the rest is filled in on the Edit profile screen
  can_choose_year?: boolean; // a slip student may still choose the year once
  department_is_stage?: boolean;
  sms_opt_in?: boolean;
  emergency_name?: string | null;
  emergency_phone?: string | null;
  emergency_relation?: string | null;
  previous_church?: string | null;
  activity_serving?: string | null;
  confession_father?: string | null;
};
// GET /api/student/departments/  (the Super Admin's list; a "stage" such as Pre-Engineering leads to real departments)
export type Department = { id: number; name: string; years: number; is_stage: boolean; leads_to: number[] };

// Lists from the server come in pages of 20: { count, next, previous, results }
export type Paginated<T> = {
  count: number;
  next: string | null; // full address of the next page, or null on the last one
  previous: string | null;
  results: T[];
};

// GET /api/service/events/  (step 8)
export type ServiceEvent = {
  id: number;
  title: string;
  description: string;
  start_date: string; // ISO text such as "2026-10-20T11:00:00+03:00"
  end_date: string;
  photo: string | null;
  status: 'UPCOMING' | 'ONGOING' | 'COMPLETED' | string; // worked out by the server from the dates
  created_by_name: string | null;
  place_name: string | null;
  place_url: string | null;
  service_group: number | null; // null = an event for everyone
  service_group_name: string | null;
  created_by?: number; // user id of the person who made the event
  // Who the event is for. All three empty = everyone.
  audience_years?: number[];
  audience_gender?: '' | 'M' | 'F';
  audience_departments?: string[];
  can_take_attendance?: boolean; // true when the server lets THIS person take attendance for the event
};

// GET /api/service/attendance/  (my own records only)
export type EventAttendance = {
  id: number;
  event: number; // the event id
  event_title: string;
  event_date: string;
  status: 'PRESENT' | 'ABSENT' | string;
  remark: string | null;
  recorded_at: string;
};

// GET /api/notifications/  (step 9)
export type AppNotification = {
  id: number;
  title: string;
  message: string;
  notification_type: 'EVENT' | 'DONATION' | 'REMINDER' | 'SYSTEM' | 'QA' | string;
  is_read: boolean;
  created_at: string;
};

// GET /api/notifications/unread-count/
export type UnreadCount = {
  count: number;
};

// GET /api/course/semester-courses/my-attendance-summary/  (step 10): one entry per course I study
export type CourseSummary = {
  semester_course: string; // the id of the semester course (a UUID)
  course_title: string;
  academic_year: number;
  semester: number; // 1 or 2
  status: 'PLANNED' | 'OPEN' | 'COMPLETED' | string;
  sessions_held: number; // class days that already have attendance marked
  present: number;
  absent: number;
  percentage: number; // 0 to 100
};

// GET /api/course/semester-courses/{id}/
export type SemesterCourseDetail = {
  id: string;
  course: string; // the curriculum id, used to find the materials
  course_details: { id: string; title: string; description: string | null; batch_year: number };
  academic_year: number;
  semester: number;
  status: string;
};

// GET /api/course/sessions/?semester_course={id}  (one class day)
export type CourseSession = {
  id: string;
  semester_course: string;
  date: string; // "2026-10-14" (a date, no time)
  topic: string | null;
  teacher_name: string | null;
};

// GET /api/course/attendance/?mine=1  (my record for one class day)
export type CourseAttendanceRecord = {
  id: string;
  session: string; // the class day id
  status: 'PRESENT' | 'ABSENT' | string;
};

// GET /api/resources/materials/?course={id}
export type Material = {
  id: string;
  title: string;
  description: string | null;
  file: string | null; // full web address of the uploaded file
  url: string | null; // or an outside link
  material_type: 'COURSE' | 'SERVICE' | 'GENERAL' | string;
  created_at: string;
};

// POST /api/donations/initiate/  (step 11)
export type InitiateDonationResponse = {
  checkout_url: string; // Chapa's payment page
  tx_ref: string; // our reference for this payment
};

// GET /api/donations/verify/{tx_ref}/  (answers 200 when paid, 400 when not paid yet)
export type VerifyDonationResponse = {
  status: string;
  amount: string;
  currency: string;
  tx_ref: string;
  date: string;
  donor_name: string;
};

// GET /api/donations/my-history/
export type DonationHistoryItem = {
  id: number;
  fund_category: string;
  donated_at: string;
  payment: {
    amount: string; // a decimal as text, for example "10.00"
    currency: string;
    status: 'PENDING' | 'COMPLETED' | 'FAILED' | string;
    transaction_reference: string;
    created_at: string;
  };
};

// GET /api/public/overview/  (public: no sign-in needed)
export type PublicOverview = {
  stats: {
    active_students: number;
    graduates: number;
    service_groups: number;
    families: number;
    events: number;
    public_questions: number;
  };
  groups: { id: number; name: string; summary: string; photo: string | null }[];
};

// GET /api/attendance/badge/me/  (smart attendance): my personal QR text, signed by the server
export type MyBadge = {
  badge: string; // "FB1.<id>.<version>.<signature>"
  name: string;
  version: number;
};

// GET /api/attendance/sessions/open-for-me/  (one open attendance session I belong to)
export type AttendanceSession = {
  id: number;
  kind: 'event' | 'class_day';
  status: 'OPEN' | 'CLOSED';
  present: number;
  roster: number;
  checked_in?: boolean; // true when I am already marked present
  event?: { id: number; title: string; start_date: string; end_date: string };
  class_day?: { id: string; date: string; topic: string | null; course: string };
};

// POST /api/attendance/sessions/{id}/self-check-in/  (200 = marked; 400/409 carry {code, detail} instead)
export type SelfCheckInResponse = {
  ok?: boolean;
  already?: boolean;
};

// GET /api/attendance/sessions/current/?event_id=  and  POST sessions/open/  (the organizer's view of a session)
export type OrganizerSession = {
  id: number;
  kind: 'event' | 'class_day';
  status: 'OPEN' | 'CLOSED';
  present: number;
  roster: number;
  event?: { id: number; title: string; start_date: string; end_date: string };
};

// GET /api/attendance/sessions/{id}/code/  (the room code changes every 30 seconds)
export type RoomCode = {
  code: string; // "123456"
  seconds_left: number;
  qr: string; // "FS1.<session id>.<6 digits>", what the students' cameras read
  window_seconds: number;
  present: number;
  roster: number;
};

// POST /api/attendance/sessions/{id}/scan/  (400 answers carry the same shape with ok: false and a code)
export type ScanResult = {
  ok: boolean;
  already?: boolean;
  code?: string; // bad_badge, old_badge, not_on_roster, closed
  detail?: string;
  student?: { id: number; name: string; photo: string | null; batch_year: number | null; department: string | null };
};

// GET /api/service/events/{id}/roster/  (the people invited to the event, with their mark so far)
export type RosterPerson = {
  id: number;
  name: string;
  email: string;
  batch_year: number | null;
  department: string | null;
  status: 'PRESENT' | 'ABSENT' | null; // null = not marked yet
  method?: 'BADGE' | 'CODE' | 'MANUAL' | null; // how live attendance marked them; null = by hand
  standing?: string; // class days only: regular, at_risk, never, no_data
};

// GET /api/course/semester-courses/  (a coordinator sees the courses where they are named, plus any they study in)
export type CoordinatedCourse = {
  id: string;
  course_details: { id: string; title: string; batch_year: number };
  academic_year: number;
  semester: number;
  status: 'PLANNED' | 'OPEN' | 'COMPLETED' | string;
  coordinators: number[]; // user ids
  enrollment_count: number;
};

// GET /api/course/sessions/?semester_course={id}  (a class day, with how many students are marked)
export type ClassDay = {
  id: string;
  semester_course: string;
  date: string; // "2026-10-14"
  topic: string | null;
  teacher_name: string | null;
  marked_count: number;
};

// GET /api/admin-console/overview/  (Super Admin only; the same numbers as the website's Overview)
export type AdminOverview = {
  users: { total: number; active: number; real: number; real_active: number; slips_used: number; slips_unused: number; students: number };
  events: { upcoming: number; total: number };
  families: { total: number; unassigned_freshers: number };
  qa: { public_pending: number; private_total: number; private_unanswered: number; needs_assignment: number };
  email: { waiting: number; failed: number; sent_today: number; daily_limit: number };
  donations?: { collected: number | string; completed: number; pending: number; failed: number };
};

// GET /api/admin-console/email/settings/  (the email outbox: limit and how many emails are in each state)
export type EmailStatus = {
  daily_limit: number;
  sent_today: number;
  remaining_today: number;
  test_notice: string;
  weekly_reminders_on: boolean;
  waiting: number;
  sent: number;
  failed: number;
  skipped: number;
};

// GET /api/qa/questions/moderation-queue/  (QA Moderator: public questions waiting for approval)
export type PublicQuestion = {
  id: string;
  display_name: string;
  category: string;
  question_body: string;
  created_at: string;
};

// GET /api/qa/answers/pending/  (QA Moderator: answers on public questions waiting for approval)
export type PendingAnswer = {
  id: number;
  question: string;
  question_body: string;
  question_category: string;
  question_asker: string;
  display_name: string;
  answer_body: string;
  created_at: string;
};

// GET /api/qa/questions/counselor-queue/  (QA Counselor: private questions in their queue; the server hides the asker
// behind a nickname unless the student chose to be named)
export type PrivateQuestion = {
  id: string;
  display_name: string;
  asker_name: string | null;
  category: string;
  question_body: string;
  created_at: string;
  answer_count: number;
  answers: { id: number; display_name: string; answer_body: string; created_at: string }[];
};

// GET /api/service/families/my-family/  (404 when the person has no family yet)
export type FamilyPerson = { id: number; name: string; email: string | null; phone: string | null };
export type FamilyChild = {
  id: number;
  name: string;
  year: number | null;
  department: string | null;
  phone: string | null;
  email?: string | null;
  dorm_block?: number | null;
  dorm_room?: number | null;
  section?: number | null;
  groups?: string[];
  event_attendance?: { present: number; absent: number };
  course_attendance?: { present: number; held: number; percentage: number | null };
};
export type FamilyMessage = {
  id: number;
  body: string;
  created_at: string;
  sender: string | null;
  mine: boolean;
  to_parents: boolean;
  to: string | null;
};
export type MyFamily = {
  id: number;
  name: string;
  religious_father: string;
  member_count: number;
  my_role: 'parent' | 'manager' | 'child';
  father: FamilyPerson | null;
  mother: FamilyPerson | null;
  messages: FamilyMessage[];
  can_send: boolean;
  children: FamilyChild[]; // filled for a father, a mother or a manager
  siblings: FamilyChild[]; // filled for a child
};

// GET /api/admin-console/families/  (Family Admin and Super Admin: every family; those without both parents come first)
export type AdminFamilyParent = { id: number; full_name: string; email: string };
export type AdminFamily = {
  id: number;
  name: string;
  member_count: number;
  father: AdminFamilyParent | null;
  mother: AdminFamilyParent | null;
  religious_father: string;
};

// GET /api/admin-console/families/distribution/  (how many first-year students wait, and the last 10 distributions)
export type DistributionBatch = {
  id: number;
  created_at: string;
  created_by: string | null;
  student_count: number;
  undone_at: string | null; // filled when somebody pressed Undo
};
export type DistributionOverview = {
  limit: number; // the biggest size a family may have
  unassigned_count: number;
  families: { id: number; name: string; member_count: number }[];
  batches: DistributionBatch[];
};

// --- Family rules (Phase 6b): GET families/distribution/setup/ and POST families/distribution/plan/ ---
export type SpreadMode = 'mix' | 'together' | 'ignore';
export type Factor = 'section' | 'dorm' | 'gender';
// One section or dorm block: its number (null = not on file) and how many students have it.
export type Spread = { value: number | null; count: number; women?: number; men?: number };
// One women : men choice the server proposes, with the students it would leave over.
export type RatioOption = { female: number; male: number; families_full: number; left_female: number; left_male: number; left_total: number };
export type DistributionSetup = {
  students: { total: number; women: number; men: number; no_gender: number };
  sections: Spread[];
  dorm_blocks: Spread[];
  rooms: { students_with_room: number; rooms: number; shared: number; largest: number };
  size: number;
  default_size: number;
  families: number;
  ratios: RatioOption[];
};
export type PlanRules = {
  size: number;
  female_per_family: number;
  male_per_family: number;
  section_mode: SpreadMode;
  dorm_mode: SpreadMode;
  dorm_level: 'room' | 'block';
  priority: Factor[];
  place_remaining?: boolean;
};
export type PlanPerson = { id: number; name: string; gender: 'M' | 'F' | null; section: number | null; dorm_block: number | null };
// The preview. `pairs` ([student id, family id]) and `new_families` are sent back unchanged to confirm.
export type PlanResult = {
  rows: {
    family_id: number;
    family_name: string;
    total: number;
    women: number;
    men: number;
    sections: Spread[];
    dorm_blocks: Spread[];
    members: PlanPerson[];
  }[];
  new_families: { temp_id: number; name: string }[];
  pairs: [number, number][];
  remaining: (PlanPerson & { reason: string })[];
  summary: { students: number; placed: number; remaining: number; families: number; size: number };
};
// POST families/distribution/auto-preview/ : late students go to families with room (new families only if needed).
export type LatePreview = {
  rows: {
    family_id: number;
    family_name: string;
    current: number;
    after: number;
    added: { id: number; name: string; dorm_block: number | null; section: number | null }[];
    is_new?: boolean;
    female?: number;
    male?: number;
  }[];
  pairs: [number, number][];
  new_families?: { temp_id: number; name: string }[];
  total_added: number;
  unplaced: { id: number; name: string; reason: string }[];
  limit: number;
};
export type ConfirmResult = { applied: number; skipped: string[]; batch: DistributionBatch | null };

// --- Parent pool (Phase 6c): GET families/parents/pool/?search= ---
export type PoolPerson = { id: number; full_name: string; email: string; gender: 'M' | 'F' | null; year: number | null; department: string };
// A chosen person: SELECTED = waits for the training, TRAINED = may be named father or mother.
export type PoolChosen = PoolPerson & { status: 'SELECTED' | 'TRAINED'; note: string; assigned: boolean; selected_by: string };
export type ParentPool = { chosen: PoolChosen[]; suggestions: PoolPerson[] };

// --- Naming fathers and mothers (Phase 6d) ---
// GET families/parents/candidates/ : the TRAINED people who are free (men = fathers, women = mothers).
export type ParentCandidate = { id: number; full_name: string; email: string; year: number; department: string };
export type ParentCandidates = {
  fathers: ParentCandidate[];
  mothers: ParentCandidate[];
  families_without_father: number;
  families_without_mother: number;
};
// POST families/parents/assign/ : one line per family; a refused line does not stop the others.
export type AssignParentsResult = {
  applied: number;
  failed: number;
  results: { family_id: number | null; family_name: string; ok: boolean; errors: Record<string, string> }[];
};

// --- Course attendance report (Phase 1b): GET /api/course/semester-courses/<id>/attendance-report/ ---
export type Standing = 'regular' | 'at_risk' | 'never' | 'no_data';
export type ReportStudent = {
  student_id: number;
  username: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  display_name: string; // the name, or "Slip 123" while the name is not written
  name_missing: boolean;
  is_slip: boolean;
  email: string;
  phone: string;
  present: number;
  absent: number;
  unmarked: number;
  percentage: number;
  standing: Standing;
  days: Record<string, 'PRESENT' | 'ABSENT'>; // class day id -> mark (a missing day was not marked)
};
export type CourseAttendanceReport = {
  semester_course: string;
  course_title: string;
  batch_year: number;
  academic_year: string;
  semester: number;
  status: string;
  sessions_total: number;
  sessions_held: number; // class days where attendance was taken
  student_count: number;
  standing_counts: Record<Standing, number>;
  regular_from: number; // the percent from which a student counts as regular (50)
  average_percentage: number;
  sessions: { id: string; date: string; topic: string; marked: boolean }[];
  students: ReportStudent[];
};

// --- Attendance insights (Phase 1b): GET /api/attendance/insights/courses/<id>/ (and later insights/events/) ---
export type InsightRow = {
  id: number | string;
  title: string;
  date: string; // class day "YYYY-MM-DD", or an event's start (ISO)
  topic?: string;
  roster: number;
  present: number;
  absent: number;
  unmarked: number;
  rate: number; // present / roster, in %
  counted: boolean; // attendance was taken (at least one Present or Absent)
};
export type Insights = {
  events: InsightRow[];
  at_risk: { id: number; name: string; batch_year: number | null; department: string | null }[];
  at_risk_total: number;
  next: { id: number | string; title: string; date: string; roster: number; expected_rate: number | null; expected_present: number | null; based_on: number } | null;
  average_rate: number | null;
  last_n: number;
};

// --- Service Admin (Phase 3) ---
// GET /api/service/groups/my-group/  (the group this person manages; 404 = none). With ?raw=1 on groups/<id>/ the
// texts come back as written (the "main" text), not translated: that is what the editor works with.
export type ManagedGroup = {
  id: number;
  name: string;
  summary: string | null;
  description: string | null;
  activities: string | null;
  requirements: string | null;
  commitment: string | null;
  contact_info: string | null;
  photo: string | null;
  video_url: string | null;
  admin_name: string | null;
  member_count: number;
  updated_at?: string;
};
// GET /api/service/groups/<id>/applicants/  (who chose the group, and its members)
export type GroupPersonFacts = {
  student_id: number;
  full_name: string;
  email: string;
  gender: 'M' | 'F' | null;
  batch_year: number | null;
  department: string;
  dorm_block: number | null;
  section: number | null;
  student_status?: 'IN_CAMPUS' | 'GRADUATED' | null;
};
export type GroupApplicant = GroupPersonFacts & {
  priority: number; // 1 = their first choice
  skills: string;
  reason: string;
  current_groups: { id: number; name: string }[];
  at_limit: boolean; // already in 2 groups: cannot be accepted
};
export type GroupMember = GroupPersonFacts & { role: string; status: string; joined_at: string };
// GET /api/service/groups/<id>/students/<student id>/  (what a group's admin may know about one student)
export type StudentCard = {
  id: number;
  full_name: string;
  email: string;
  gender: 'M' | 'F' | null;
  is_active: boolean;
  date_joined: string;
  batch_year: number | null;
  department: string;
  student_status: string | null;
  dorm_block: number | null;
  dorm_room: number | null;
  section: number | null;
  personal_phone: string;
  telegram_username: string;
  previous_church: string;
  activity_serving: string;
  service_groups: string[];
  family: string | null;
  choice?: { priority: number; skills: string; reason: string } | null;
};

// --- Q&A, Phase 4 ---
// GET /api/qa/questions/unanswered/  (QA Moderator: approved public questions with no approved answer for over a week)
export type StaleQuestion = {
  id: string;
  display_name: string;
  category: string;
  question_body: string;
  created_at: string;
  days_waiting: number;
  pending_answers: number; // answers already written that wait for approval
};
// GET /api/qa/questions/my-contributions/ -> { questions, answers }: everything I asked and answered
export type MyAnswer = { id: number; question: string; display_name: string; answer_body: string; created_at: string; is_approved: boolean };

// --- Service groups for a student ---
// GET /api/service/selections/  (my three choices; 1 = first choice)
export type GroupSelection = { id: number; service_group: number; service_group_name?: string; priority: number; skills: string | null; reason: string | null };
// GET /api/service/groups/my-membership/  (404 = in no group). role "ADMIN" = I run a group, which is not joining one.
export type MyMembership = {
  role: string;
  max_groups?: number;
  memberships?: { service_group_id: number; service_group_name: string; role: string; status: string }[];
};

// --- Q&A for a student: GET /api/qa/questions/ (public, approved), .../private-inbox/, .../my-contributions/ ---
export type QaAnswer = { id: number; question: string; responder: number | null; display_name: string; answer_body: string; created_at: string; is_approved: boolean };
export type QaQuestion = {
  id: string;
  user: number | null; // who asked (null for a visitor)
  display_name: string; // the nickname shown
  category: string;
  question_body: string;
  visibility: 'PUBLIC' | 'PRIVATE';
  answer_count: number;
  created_at: string;
  is_approved: boolean;
  answers: QaAnswer[];
};

// --- Super Admin, Users and roles (Phase 5): GET /api/admin-console/users/ ---
export type AdminUser = {
  id: number;
  username: string;
  email: string;
  full_name: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  is_active: boolean;
  roles: string[];
  date_joined: string;
  gender: 'M' | 'F' | null;
  batch_year: number | null;
  department: string;
  dorm_block: number | null;
  section: number | null;
  service_group: string | null;
  student_status: 'IN_CAMPUS' | 'GRADUATED' | null;
  setup?: { pending: boolean; expired: boolean; needs_name: boolean; deadline: string; days_left: number } | null;
};
// GET /api/admin-console/roles/ : min_year = the year of study a role needs; via_group = given by naming a group's admin
export type RoleOption = { name: string; label: string; min_year?: number | null; via_group?: boolean };
// GET /api/admin-console/users/filters/ : the choices of the filters and the head count of each choice
export type UserFilterOptions = {
  batches: number[];
  departments: string[];
  dorm_blocks: number[];
  sections: number[];
  groups: { id: number; name: string }[];
  counts?: Record<string, Record<string, number>>; // counts[filter][value]; department values are lower case
};
// GET /api/admin-console/users/<id>/ : everything about one person (the private part only for the Super Admin)
export type PersonCard = StudentCard & {
  roles?: string[];
  full?: boolean;
  emergency_name?: string;
  emergency_phone?: string;
  emergency_relation?: string;
  home_address?: string;
  confession_father?: string;
  sms_opt_in?: boolean;
};
export type Specialization = 'ACADEMIC' | 'SOUL_TEACHER' | 'FAMILY' | 'PSYCHOTHERAPIST' | 'OTHER';

// --- Super Admin: departments and the yearly rollover (Phase 5b) ---
// GET /api/admin-console/departments/ : the full row (the student list /api/student/departments/ is shorter)
export type AdminDepartment = Department & { is_active: boolean; leads_to_names: string[]; effective_years: number; student_count: number };
// GET /api/admin-console/academic-year/ : what "Start new year" WOULD do (nothing is changed by reading it)
export type RolloverPreview = {
  by_year: { year: number; count: number; graduating: number }[];
  promote: number;
  graduate: number;
  unknown_year: number;
  unknown_department: number;
  graduating_by_department: { department: string; count: number }[];
  graduating_with_roles: { name: string; roles: string[] }[];
  too_soon: boolean; // a new year was started recently: running again moves students up twice
  last_run_at: string | null;
  default_years: number;
};
export type RolloverRun = {
  id: number;
  label: string;
  performed_at: string;
  performed_by: string | null;
  promoted: number;
  graduated: number;
  skipped: number;
  undone_at: string | null;
  can_undo: boolean;
};
export type AcademicYearData = { preview: RolloverPreview; history: RolloverRun[] };

// --- Super Admin: service groups (Phase 5c): GET /api/admin-console/service-groups/ ---
export type AdminGroup = {
  id: number;
  name: string;
  summary: string;
  description: string;
  activities: string;
  requirements: string;
  commitment: string;
  contact_info: string;
  photo: string | null;
  video_url: string;
  admin: { id: number; full_name: string; email: string } | null;
  member_count: number | null;
  updated_at: string;
};

// --- Super Admin: courses (Phase 5d) ---
// GET /api/course/curriculums/ : a course as it is taught every year to one batch (year of study)
export type Curriculum = { id: string; title: string; description: string | null; batch_year: number; is_active: boolean };
// GET /api/course/semester-courses/ : a curriculum opened for one year and semester
export type SemesterCourseRow = {
  id: string;
  course: string; // the curriculum's id
  course_details: Curriculum;
  academic_year: number;
  semester: number;
  coordinators: number[];
  coordinators_details: { id: number; first_name: string; middle_name?: string; last_name: string; email: string }[];
  enrollment_count?: number;
  status?: 'PLANNED' | 'OPEN' | 'COMPLETED';
};

// --- Super Admin: sub-admins (Phase 5e): GET /api/admin-console/sub-admins/ (one row per admin role) ---
export type SubAdminRole = {
  name: string;
  label: string;
  description: string;
  min_year?: number | null;
  members: { id: number; full_name: string; email: string; is_active: boolean }[];
};

// --- Super Admin: private Q&A (Phase 5f) ---
// GET /api/admin-console/qa/counselors/ : each counselor, what they answer, and how many questions they hold
export type Counselor = { id: number; full_name: string; email: string; specializations: Specialization[]; assigned_count: number };
// GET /api/qa/questions/counselor-queue/ as the Super Admin sees it (every private question, with its assignment)
export type AdminPrivateQuestion = {
  id: string;
  category: string;
  question_body: string;
  created_at: string;
  asker_name: string | null;
  specialization: Specialization | null; // the kind of counselor the category asks for
  assigned_to: { id: number; name: string }[];
  needs_assignment: boolean; // nobody can see it until a counselor is assigned
  answer_count: number;
};

// --- Super Admin: donations report (Phase 5f): GET /api/admin-console/donations/ (a page of rows + a summary) ---
export type DonationRow = {
  id: number;
  date: string;
  donor: string;
  kind: 'student' | 'guest';
  email: string;
  fund: string;
  fund_label: string;
  amount: number | string;
  currency: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED';
  reference: string;
};
export type DonationsSummary = { collected: number | string; completed: number; pending: number; failed: number; by_fund: { key: string; label: string; amount: number | string }[] };

// --- Super Admin: messages (Phase 5f) ---
// GET /api/admin-console/sms/settings/
export type SmsSettings = { enabled: boolean; monthly_limit: number; sent_this_month: number; remaining_this_month: number };
// GET /api/admin-console/sms/logs/?status=  (one text message that was sent, or why it was not)
export type SmsLogRow = { id: number; created_at: string; user: string | null; phone: string; trigger: string; status: 'SENT' | 'FAILED' | 'LIMIT_REACHED' | 'INVALID_PHONE'; provider: string; error: string };
// GET /api/admin-console/email/outbox/?status=  (one email waiting in, or gone from, the outbox)
export type EmailOutboxRow = {
  id: number;
  created_at: string;
  sent_at: string | null;
  user: string | null;
  email: string;
  kind: string;
  event: string | null;
  subject: string;
  status: 'WAITING' | 'SENT' | 'FAILED' | 'SKIPPED';
  attempts: number;
  error: string;
};

// --- Super Admin: register students from a list (Phase 5g) ---
// One row of the uploaded Excel list, as the server read it (errors = cannot be registered; warnings = look twice)
export type ImportRow = {
  row: number;
  first_name: string;
  middle_name: string;
  last_name: string;
  gender: string | null;
  department: string;
  phone: string;
  dorm_block: number | null;
  dorm_room: number | null;
  section: number | null;
  errors: string[];
  warnings: string[];
};
// POST accounts/import/preview/ (the file): nothing is saved yet
export type ImportPreview = { rows: ImportRow[]; total: number; valid: number; invalid: number; warnings: number; chunk_limit: number; grace_days: number };
// POST accounts/import/commit/ or blank/ : the accounts made, each with its password (shown ONLY now)
export type ImportResult = { batch_id: number; created: import('@/lib/slips').Credential[]; rejected: { row: number; errors: string[] }[] };
export type ImportBatchRow = { id: number; created_at: string; created_by: string | null; grace_days: number; undone_at: string | null; created: number; signed_in: number; completed: number };
// GET accounts/import/progress/ : where every slip stands
export type SlipStep = 'never' | 'no_name' | 'on_slip' | 'needs_password' | 'done';
export type SlipSummary = { total: number; never: number; no_name: number; on_slip: number; needs_password: number; done: number; expired: number };
export type SlipRow = { id: number; name: string; email: string; step: SlipStep; expired: boolean; deadline: string; days_left: number; last_login: string | null; batch: number | null };
