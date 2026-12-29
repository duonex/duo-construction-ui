/** Shapes returned by the CPR API (dates are ISO strings, money is a number). */

export type MasterType = 'CLIENT' | 'EMPLOYEE' | 'SUBCONTRACTOR' | 'SUPPLIER';

export type ApplicationRoleCode = 'ADMIN' | 'HR' | 'SITE_ENGINEER' | 'EMPLOYEE' | 'FINANCE';

export type RbacModuleKey =
  | 'dashboard'
  | 'employees'
  | 'projects'
  | 'attendance'
  | 'leaves'
  | 'payroll'
  | 'salary_advances'
  | 'accounts_finance'
  | 'materials_inventory'
  | 'purchases_vendors'
  | 'boq_estimation'
  | 'tasks_site_reports'
  | 'documents_contracts'
  | 'company_settings';

export type PermissionMatrix = Record<RbacModuleKey, Record<string, boolean>>;

export interface RbacModuleDefinition {
  key: RbacModuleKey;
  name: string;
  description: string;
  standardPermissions: string[];
  specialPermissions: {
    key: string;
    label: string;
    description: string;
  }[];
}

export interface RbacMeResponse {
  user_id: number;
  master_type: MasterType;
  is_admin: boolean;
  roles: string[];
  application_roles: ApplicationRoleCode[];
  permissions: PermissionMatrix;
  attendance_permission: {
    can_view: boolean;
    can_check_in: boolean;
    can_check_out: boolean;
    can_mark_manual: boolean;
    can_edit: boolean;
    can_delete: boolean;
    can_view_reports: boolean;
  } | null;
}

export interface RbacAuditLogEntry {
  id: number;
  role: { id: number; code: string; name: string } | null;
  target_user: { id: number; code: string | null; name: string } | null;
  actor: { id: number; code: string | null; name: string };
  module_key: string;
  module_name: string;
  permission_key: string;
  previous_value: string;
  new_value: string;
  changed_at: string;
}

export interface AuthUser {
  id: number;
  code: string | null;
  master_type: MasterType;
  name: string;
  email: string | null;
  username: string | null;
  roles: string[];
  permissions?: PermissionMatrix;
  attendance_permission?: RbacMeResponse['attendance_permission'];
}

export interface Ref {
  id: number;
  code?: string | null;
  name: string;
}

export interface Role {
  id: number;
  code: string;
  name: string;
  description: string | null;
  is_system: boolean;
  _count?: { users: number };
}

export interface UserMaster {
  id: number;
  code: string | null;
  master_type: MasterType;
  name: string;
  company_name: string | null;
  contact_person: string | null;
  email: string | null;
  phone: string | null;
  alt_phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  gst_no: string | null;
  pan_no: string | null;
  designation: string | null;
  joining_date: string | null;
  salary_type: string | null;
  salary_amount: number | null;
  trade: string | null;
  bank_name: string | null;
  bank_account: string | null;
  bank_ifsc: string | null;
  username: string | null;
  can_login: boolean;
  last_login: string | null;
  is_active: boolean;
  notes: string | null;
  roles: { id: number; code: string; name: string }[];
  role_codes: string[];
  _count?: { project_memberships: number; client_projects: number; tasks_assigned_to: number };
}

export type ProjectStatus = 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';

export interface ProjectMember {
  id: number;
  project_id: number;
  user_master_id: number;
  project_role: string | null;
  assigned_date: string | null;
  released_date: string | null;
  is_active: boolean;
  user_master: {
    id: number;
    code: string | null;
    name: string;
    master_type: MasterType;
    phone: string | null;
    designation: string | null;
    trade: string | null;
    roles: { code: string; name: string }[];
  };
}

export interface Project {
  id: number;
  code: string | null;
  name: string;
  description: string | null;
  project_type: string | null;
  status: ProjectStatus;
  client_id: number | null;
  site_name: string | null;
  site_address: string | null;
  city: string | null;
  latitude?: number | null;
  longitude?: number | null;
  attendance_radius_m?: number;
  attendance_settings?: ProjectAttendanceSettings | null;
  total_sqft: number | null;
  budget: number;
  progress: number;
  start_date: string | null;
  expected_end_date: string | null;
  actual_end_date: string | null;
  client: { id: number; code: string | null; name: string; company_name: string | null; phone: string | null } | null;
  _count?: { members: number; tasks: number };
  members?: ProjectMember[];
  summary?: {
    tasks_by_status: Record<string, number>;
    overdue_tasks: number;
    extra_works_by_status: Record<string, number>;
    approved_quotation_value: number;
    approved_extra_work_value: number;
    contract_value: number;
    pending_material_requests: number;
    open_tool_requests: number;
    financials?: { invoiced: number; received: number; purchases: number; purchases_paid: number; materials_issued: number; attendance_days: number };
  };
}

export type QuotationStatus = 'DRAFT' | 'SENT' | 'APPROVED' | 'REJECTED';

export interface QuotationItem {
  id?: number;
  sort_order?: number;
  description: string;
  unit: string | null;
  quantity: number;
  rate: number;
  amount?: number;
}

export interface Quotation {
  id: number;
  code: string | null;
  client_id: number;
  project_id: number | null;
  title: string;
  site_address: string | null;
  quotation_date: string;
  valid_until: string | null;
  status: QuotationStatus;
  subtotal: number;
  discount_amount: number;
  tax_percent: number;
  tax_amount: number;
  total_amount: number;
  terms: string | null;
  notes: string | null;
  decided_at: string | null;
  created_at: string;
  client: {
    id: number;
    code: string | null;
    name: string;
    company_name: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    gst_no: string | null;
  };
  project: Ref | null;
  items?: QuotationItem[];
}

export type ExtraWorkStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

export interface ExtraWork {
  id: number;
  code: string | null;
  project_id: number;
  title: string;
  description: string | null;
  unit: string | null;
  quantity: number;
  rate: number;
  amount: number;
  status: ExtraWorkStatus;
  requested_on: string | null;
  decided_at: string | null;
  completed_at: string | null;
  remarks: string | null;
  created_by: number | null;
  project: Ref & { client_id: number | null };
  created_by_name: string | null;
  decided_by_name: string | null;
}

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TaskStatus = 'ASSIGNED' | 'IN_PROGRESS' | 'SUBMITTED' | 'REOPENED' | 'COMPLETED' | 'CANCELLED';

export interface TaskUpdate {
  id: number;
  action: string;
  status_from: TaskStatus | null;
  status_to: TaskStatus | null;
  progress: number | null;
  comment: string | null;
  attachment_url: string | null;
  created_at: string;
  user_master: { id: number; name: string };
}

export interface Task {
  id: number;
  code: string | null;
  project_id: number;
  title: string;
  description: string | null;
  priority: Priority;
  assigned_to: number;
  assigned_by: number;
  start_date: string | null;
  eta: string;
  status: TaskStatus;
  progress: number;
  started_at: string | null;
  submitted_at: string | null;
  completed_at: string | null;
  completion_note: string | null;
  review_note: string | null;
  created_at: string;
  project: Ref & { site_name: string | null };
  assignee: Ref & { phone: string | null };
  assigner: Ref;
  updates?: TaskUpdate[];
  is_overdue: boolean;
  completed_on_time: boolean | null;
  delay_hours: number | null;
}

export interface TaskSummary {
  by_status: Record<string, number>;
  overdue: number;
  due_today: number;
  awaiting_review: number;
}

export interface Material {
  id: number;
  code: string | null;
  name: string;
  category: string | null;
  unit: string;
  description: string | null;
  min_stock: number;
  current_stock: number;
  standard_rate: number | null;
  is_active: boolean;
  is_low_stock: boolean;
  transactions?: MaterialTransaction[];
}

export interface MaterialTransaction {
  id: number;
  material_id: number;
  txn_type: 'IN' | 'OUT' | 'ADJUSTMENT';
  quantity: number;
  balance_after: number;
  rate: number | null;
  amount: number | null;
  invoice_no: string | null;
  payment_status: 'PAID' | 'PENDING' | null;
  txn_date: string;
  notes: string | null;
  material: Ref & { unit: string };
  supplier: Ref | null;
  project: Ref | null;
  material_request: { id: number; code: string | null } | null;
}

export type RequestStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'ISSUED'
  | 'PARTIALLY_RETURNED'
  | 'RETURNED';

export interface MaterialRequest {
  id: number;
  code: string | null;
  project_id: number;
  requested_by: number;
  required_date: string | null;
  priority: Priority;
  status: RequestStatus;
  remarks: string | null;
  admin_remarks: string | null;
  decided_at: string | null;
  issued_at: string | null;
  created_at: string;
  project: Ref;
  requester: Ref;
  items: {
    id: number;
    material_id: number;
    requested_qty: number;
    approved_qty: number | null;
    issued_qty: number;
    remarks: string | null;
    material: Ref & { unit: string; current_stock: number };
  }[];
  decided_by_name: string | null;
  issued_by_name: string | null;
}

export interface Tool {
  id: number;
  code: string | null;
  name: string;
  category: string | null;
  ownership: 'OWNED' | 'RENTED';
  total_qty: number;
  available_qty: number;
  purchase_price: number | null;
  condition: 'GOOD' | 'NEEDS_REPAIR' | 'DAMAGED';
  description: string | null;
  is_active: boolean;
  issued_qty: number;
  active_rentals: number | ToolRental[];
  on_site?: { id: number; code: string | null; expected_return_date: string | null; issued_at: string | null; project: Ref; qty_out: number }[];
}

export interface ToolRequest {
  id: number;
  code: string | null;
  project_id: number;
  requested_by: number;
  required_date: string | null;
  expected_return_date: string | null;
  status: RequestStatus;
  remarks: string | null;
  admin_remarks: string | null;
  decided_at: string | null;
  issued_at: string | null;
  returned_at: string | null;
  created_at: string;
  project: Ref;
  requester: Ref;
  items: {
    id: number;
    tool_id: number;
    requested_qty: number;
    approved_qty: number | null;
    issued_qty: number;
    returned_qty: number;
    remarks: string | null;
    tool: Ref & { available_qty: number };
  }[];
  decided_by_name: string | null;
  issued_by_name: string | null;
  is_overdue: boolean;
}

export interface ToolRental {
  id: number;
  code: string | null;
  tool_id: number;
  vendor_id: number;
  project_id: number | null;
  quantity: number;
  rate: number;
  rate_type: 'DAY' | 'WEEK' | 'MONTH';
  start_date: string;
  expected_return_date: string | null;
  returned_date: string | null;
  deposit_amount: number | null;
  total_amount: number | null;
  payment_status: 'PAID' | 'PENDING';
  status: 'ACTIVE' | 'RETURNED';
  notes: string | null;
  tool: Ref & { ownership: string; available_qty: number };
  vendor: Ref & { company_name: string | null; phone: string | null };
  project: Ref | null;
  accrued_amount: number | null;
  is_overdue: boolean;
}

export interface UserSettings {
  email_notifications: boolean;
  sms_notifications: boolean;
  theme: string;
  language: string;
}

export interface DashboardSummary {
  projects: { by_status: Record<string, number>; total: number };
  recent_projects: Pick<Project, 'id' | 'code' | 'name' | 'status' | 'progress' | 'site_name' | 'expected_end_date'>[];
  tasks?: TaskSummary & {
    upcoming: (Pick<Task, 'id' | 'code' | 'title' | 'status' | 'priority' | 'progress' | 'eta' | 'is_overdue'> & {
      project: Ref;
      assignee: Ref;
    })[];
  };
  requests?: {
    material_pending_approval: number;
    material_awaiting_issue: number;
    tool_pending_approval: number;
    tool_awaiting_release: number;
    tool_requests_on_site: number;
  };
  inventory?: {
    low_stock: Pick<Material, 'id' | 'code' | 'name' | 'unit' | 'current_stock' | 'min_stock'>[];
    low_stock_count: number;
    active_rentals: number;
    overdue_rentals: number;
    unpaid_purchases: { count: number; amount: number };
  };
  quotations?: { status: string; count: number; value: number }[];
  extra_works?: { status: string; count: number; value: number }[];
  masters?: Partial<Record<MasterType, number>>;
  accounts?: AccountsSummary;
  payroll?: { month: number; year: number; by_status: Partial<Record<PayslipStatus, { count: number; net: number }>>; net_total: number; advances_outstanding: number };
  attendance_today?: { date: string; employees: number; marked: number; unmarked: number; by_status: Partial<Record<AttendanceStatus, number>> };
}

/* ───────────── Module 5 · HR & payroll ───────────── */

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE' | 'HOLIDAY';
export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'UPI' | 'CHEQUE' | 'OTHER';

export interface EmployeeRef {
  id: number;
  code: string | null;
  name: string;
  designation: string | null;
  phone?: string | null;
  salary_type?: string | null;
  salary_amount?: number | null;
  roles?: { code: string; name: string }[];
}

export interface Attendance {
  id: number;
  user_master_id: number;
  date: string;
  status: AttendanceStatus;
  project_id: number | null;
  check_in: string | null;
  check_out: string | null;
  check_in_latitude?: number | null;
  check_in_longitude?: number | null;
  check_in_gps_accuracy?: number | null;
  check_in_selfie_path?: string | null;
  check_out_latitude?: number | null;
  check_out_longitude?: number | null;
  check_out_gps_accuracy?: number | null;
  check_out_selfie_path?: string | null;
  overtime_hours: number;
  notes: string | null;
  marked_by: number | null;
  employee?: EmployeeRef;
  project?: Ref | null;
}

export type AttendanceCheckInMethod = 'SELFIE_AND_LOCATION' | 'LOCATION';
export type AttendanceLocationMode = 'STRICT' | 'TOLERANT';

export interface ProjectAttendanceSettings {
  id?: number | null;
  project_id?: number;
  check_in_method: AttendanceCheckInMethod;
  location_mode: AttendanceLocationMode;
  required_gps_accuracy: number;
  grace_period_minutes: number;
  half_day_hours: number;
  check_in_time: string | null;
  check_out_time: string | null;
}

export interface AttendanceAssignedProject {
  id: number;
  code: string | null;
  name: string;
  check_in_method: AttendanceCheckInMethod;
  check_in_time: string | null;
  check_out_time: string | null;
  has_gps_configured: boolean;
}

export interface AttendanceTodayResponse {
  date: string;
  attendance: Attendance | null;
  configured_timing: { check_in_time: string | null; check_out_time: string | null } | null;
  assigned_projects: AttendanceAssignedProject[];
  permissions: { can_check_in: boolean; can_check_out: boolean };
}

export interface AttendanceRoster {
  date: string;
  can_mark: boolean;
  rows: { employee: EmployeeRef; attendance: Attendance | null }[];
}

export interface AttendanceMonthly {
  month: number;
  year: number;
  days_in_month: number;
  rows: {
    employee: EmployeeRef;
    days: Record<number, AttendanceStatus>;
    totals: Record<AttendanceStatus, number> & { overtime_hours: number };
    unmarked: number;
  }[];
}

export interface SalaryAdvance {
  id: number;
  code: string | null;
  user_master_id: number;
  amount: number;
  recovered_amount: number;
  balance: number;
  is_settled: boolean;
  advance_date: string;
  method: PaymentMethod;
  reason: string | null;
  employee: EmployeeRef;
}

export type PayslipStatus = 'DRAFT' | 'APPROVED' | 'PAID';

export interface Payslip {
  id: number;
  code: string | null;
  user_master_id: number;
  month: number;
  year: number;
  salary_type: string;
  salary_rate: number;
  days_in_month: number;
  present_days: number;
  half_days: number;
  absent_days: number;
  leave_days: number;
  holiday_days: number;
  payable_days: number;
  overtime_hours: number;
  basic_amount: number;
  overtime_amount: number;
  allowances: number;
  deductions: number;
  advance_recovery: number;
  gross_amount: number;
  net_amount: number;
  status: PayslipStatus;
  approved_at: string | null;
  paid_on: string | null;
  payment_method: PaymentMethod | null;
  payment_ref: string | null;
  notes: string | null;
  employee: EmployeeRef & { email: string | null; bank_name: string | null; bank_account: string | null; bank_ifsc: string | null };
  unmarked_days?: number;
  advance_balance?: number;
}

export interface PayrollSummary {
  month: number;
  year: number;
  eligible_employees: number;
  payslips: number;
  by_status: Record<PayslipStatus, { count: number; net: number }>;
  gross_total: number;
  net_total: number;
  advance_recovery_total: number;
  paid_total: number;
}

/* ───────────── Module 6 · Accounts ───────────── */

export type Settlement = 'UNPAID' | 'PARTIAL' | 'PAID';

export interface BillItem {
  id: number;
  material_id?: number | null;
  description: string;
  unit: string | null;
  quantity: number;
  rate: number;
  amount: number;
  sort_order: number;
  material?: { id: number; code: string | null; name: string; unit: string } | null;
}

export interface PartyRef {
  id: number;
  code: string | null;
  name: string;
  company_name: string | null;
  phone: string | null;
  email?: string | null;
  gst_no: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  master_type?: MasterType;
}

interface BillBase {
  id: number;
  code: string | null;
  project_id: number | null;
  due_date: string | null;
  subtotal: number;
  discount_amount: number;
  tax_percent: number;
  tax_amount: number;
  total_amount: number;
  paid_amount: number;
  balance: number;
  is_overdue: boolean;
  settlement: Settlement;
  notes: string | null;
  created_at: string;
  project: { id: number; code: string | null; name: string; site_name?: string | null } | null;
  items?: BillItem[];
  _count?: { items: number; payments: number };
}

export interface Purchase extends BillBase {
  supplier_id: number;
  bill_no: string | null;
  bill_date: string;
  status: 'RECORDED' | 'CANCELLED';
  supplier: PartyRef;
  payments?: { id: number; amount: number; paid_on: string; method: PaymentMethod; reference: string | null; notes: string | null }[];
}

export interface Invoice extends BillBase {
  client_id: number;
  title: string;
  invoice_date: string;
  billing_address: string | null;
  status: 'DRAFT' | 'ISSUED' | 'CANCELLED';
  terms: string | null;
  issued_at: string | null;
  client: PartyRef;
  payments?: { id: number; amount: number; received_on: string; method: PaymentMethod; reference: string | null; notes: string | null }[];
}

export interface AccountsSummary {
  receivable: { count: number; amount: number };
  receivable_overdue: { count: number; amount: number };
  invoiced_this_month: number;
  received_this_month: number;
  payable?: { count: number; amount: number };
  payable_overdue?: { count: number; amount: number };
  purchases_this_month?: number;
  paid_this_month?: number;
}

/* ───────────── Project Workspace Modules ───────────── */

export type ProjectModuleKey =
  | 'overview'
  | 'boq'
  | 'milestones'
  | 'tasks'
  | 'site-updates'
  | 'gallery'
  | 'documents'
  | 'workers'
  | 'materials'
  | 'equipment'
  | 'qa-qc'
  | 'safety'
  | 'expenses';

export type MilestoneStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'DELAYED';

export interface ProjectMilestone {
  id: string;
  project_id: number;
  phase_code: string;
  title: string;
  planned_start: string;
  planned_end: string;
  actual_end?: string;
  weightage: number;
  progress: number;
  status: MilestoneStatus;
  billing_linked: boolean;
  notes?: string;
}

export type SiteWeather = 'SUNNY' | 'CLOUDY' | 'RAINY' | 'WINDY';

export interface SiteMediaAttachment {
  id: string;
  url: string;
  caption: string;
  client_visible: boolean;
}

export interface SiteUpdate {
  id: string;
  project_id: number;
  date: string;
  title: string;
  weather: SiteWeather;
  workforce_count: number;
  work_done: string;
  hindrances?: string;
  milestone_id?: string;
  milestone_title?: string;
  created_by_name: string;
  created_at: string;
  photos: SiteMediaAttachment[];
}

export type GalleryTag = 'PROGRESS' | 'INSPECTION' | 'SNAG' | 'SAFETY' | 'HANDOVER';

export interface GalleryPhoto {
  id: string;
  project_id: number;
  url: string;
  caption: string;
  tag: GalleryTag;
  milestone_title?: string;
  date: string;
  client_visible: boolean;
  uploaded_by: string;
  source: 'GALLERY' | 'SITE_UPDATE' | 'QA_QC';
}

export type ProjectDocCategory = 'DRAWING' | 'CONTRACT' | 'BOQ' | 'PERMIT' | 'RFI' | 'SUBMITTAL' | 'HANDOVER';
export type ProjectDocStatus = 'DRAFT' | 'FOR_REVIEW' | 'IFC' | 'APPROVED' | 'SUPERSEDED';

export interface ProjectDocument {
  id: string;
  project_id: number;
  code: string;
  title: string;
  category: ProjectDocCategory;
  revision: string;
  status: ProjectDocStatus;
  discipline?: string;
  file_url?: string;
  uploaded_by: string;
  updated_at: string;
  notes?: string;
}

export type ExpenseCategory =
  | 'PETTY_CASH'
  | 'TRANSPORT'
  | 'LABOUR_MISC'
  | 'SITE_UTILITY'
  | 'LOCAL_MATERIAL'
  | 'PERMIT_FEE'
  | 'OTHER';

export type SiteExpenseStatus = 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'REIMBURSED';

export interface SiteExpense {
  id: string;
  project_id: number;
  date: string;
  category: ExpenseCategory;
  title: string;
  payee: string;
  amount: number;
  payment_method: PaymentMethod;
  receipt_ref?: string;
  status: SiteExpenseStatus;
  submitted_by: string;
  notes?: string;
}

export type SnagSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type SnagStatus = 'OPEN' | 'IN_PROGRESS' | 'READY_FOR_CHECK' | 'CLOSED';

export interface SnagItem {
  id: string;
  project_id: number;
  code: string;
  title: string;
  location: string;
  category: 'QA_CHECKLIST' | 'NCR' | 'SNAG';
  severity: SnagSeverity;
  status: SnagStatus;
  assigned_to: string;
  due_date: string;
  photo_url?: string;
  notes?: string;
}

export type SafetyLogType = 'TOOLBOX_TALK' | 'WORK_PERMIT' | 'INCIDENT' | 'PPE_AUDIT';

export interface SafetyLog {
  id: string;
  project_id: number;
  date: string;
  log_type: SafetyLogType;
  title: string;
  attendees_count: number;
  status: 'OPEN' | 'CLEARED' | 'CLOSED';
  supervisor_name: string;
  notes?: string;
}

export interface SubcontractPackage {
  id: string;
  project_id: number;
  subcontractor_id: number;
  subcontractor_name: string;
  trade: string;
  work_order_no: string;
  contract_value: number;
  measured_value: number;
  billed_value: number;
  retention_pct: number;
  status: 'ACTIVE' | 'COMPLETED' | 'ON_HOLD';
  start_date: string;
  end_date?: string;
  notes?: string;
}
