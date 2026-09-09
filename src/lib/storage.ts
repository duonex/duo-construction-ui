// localStorage helper functions for CPR Construction ERP
import { decodeTokenPayload } from './authUtils';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'Admin' | 'Site Engineer' | 'Client';
  password?: string; // hashed password
  status: 'Active' | 'Inactive';
  clientId?: string; // linked to Client ID if role is Client
  engineerId?: string; // linked to Site Engineer if role is Site Engineer
  avatar?: string;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
}

export interface Milestone {
  id: string;
  title: string;
  dueDate: string;
  status: 'Pending' | 'Completed';
}

export interface ProjectDocument {
  id: string;
  title: string;
  fileType: string;
  uploadDate: string;
  fileSize: string;
  fileUrl?: string;
}

export interface Project {
  id: string;
  name: string;
  type: 'Residential' | 'Commercial' | 'Industrial' | 'Custom';
  status: 'Active' | 'Pending' | 'Completed' | 'Delayed';
  progress: number;
  startDate: string;
  endDate: string;
  budget: number;
  spent: number;
  siteId: string;
  managerId: string;
  location: string;
  totalSqFt: number;
  clientId: string;
  assignedWorkers: string[]; // worker IDs
  siteImages?: string[]; // base64 site images uploaded by engineers
  stage?: 'Planning' | 'In Progress' | 'Completed' | 'On Hold';
  milestones?: Milestone[];
  documents?: ProjectDocument[];
}

export interface Worker {
  id: string;
  name: string;
  role: string;
  salaryType: 'Day' | 'Week' | 'Month';
  salaryAmount: number;
  dailyWage: number;
  daysWorked: number;
  phone: string;
  address: string;
  status: 'Active' | 'Inactive';
  siteId: string; // linked to project ID
}

export interface WorkerTransaction {
  id: string;
  workerId: string;
  workerName: string;
  projectId: string;
  date: string; // "YYYY-MM-DD"
  type: 'Advance Payment' | 'Weekly Salary' | 'Daily Payout' | 'Monthly Salary' | 'Salary Settlement' | 'Advance Deducted';
  salaryType: 'Day' | 'Week' | 'Month';
  salaryPeriod: string; // e.g. "Week 34, Aug 2026", "26 Aug 2026"
  salaryAmount: number;
  advanceAmount: number;
  paymentAmount: number;
  remainingBalance: number;
  status: 'Paid' | 'Pending';
  notes: string;
}

export interface Site {
  id: string;
  name: string;
  address: string;
  projectId: string;
}

export interface Material {
  id: string;
  name: string;
  unit: string;
  currentStock: number;
  minStock: number;
  siteId: string;
}

export interface MaterialTransaction {
  id: string;
  materialId: string;
  materialName: string;
  projectId: string;
  type: 'Credit' | 'Debit'; // Credit adds stock, Debit consumes/uses stock
  quantity: number;
  unit: string;
  rate?: number; // Unit price
  supplierName?: string; // e.g. "abc" for credit
  amount?: number; // total cost = quantity * rate
  date: string; // "YYYY-MM-DD"
  dayOfWeek?: string; // "Saturday", "Monday", etc.
  status: 'Paid' | 'Pending'; // pending amounts
  notes?: string;
}

export interface ProjectExpense {
  id: string;
  projectId: string;
  amount: number;
  date: string; // "YYYY-MM-DD"
  category: 'Labor' | 'Material' | 'Tea/Food' | 'Transportation' | 'Equipment' | 'Other';
  subCategory?: string; // e.g. "Tea/Food", "Transportation", "Equipment", "Custom"
  description: string;
  workerId?: string;
  workerName?: string;
  materialId?: string;
  materialName?: string;
  quantity?: number;
  unit?: string;
  rate?: number;
  vendor?: string;
  vehicleDetails?: string;
  notes?: string;
}

export interface Attendance {
  id: string;
  workerId: string;
  date: string;
  status: 'Present' | 'Absent' | 'Half Day';
}

export interface Payment {
  id: string;
  workerId: string;
  amount: number;
  date: string;
  status: 'Paid' | 'Pending';
}

export interface Report {
  id: string;
  projectId: string;
  title: string;
  content: string;
  date: string;
  type: 'Progress' | 'Financial' | 'Safety';
  uploadedBy?: string; // name of user
  fileUrl?: string; // base64 site image URL if attached
}

export interface ProjectAssignment {
  projectId: string;
  engineerId: string;
}

// Storage keys
const KEYS = {
  TOKEN: 'cpr_jwt_token',
  USERS: 'cpr_users',
  PROJECTS: 'cpr_projects',
  WORKERS: 'cpr_workers',
  WORKER_TRANSACTIONS: 'cpr_worker_transactions',
  SITES: 'cpr_sites',
  MATERIALS: 'cpr_materials',
  CLIENTS: 'cpr_clients',
  MATERIAL_TRANSACTIONS: 'cpr_material_transactions',
  PROJECT_EXPENSES: 'cpr_project_expenses',
  ATTENDANCE: 'cpr_attendance',
  PAYMENTS: 'cpr_payments',
  REPORTS: 'cpr_reports',
  PROJECT_ASSIGNMENTS: 'cpr_project_assignments',
  INITIALIZED: 'cpr_initialized_v6', // incremented for worker advances & project expense report overhaul
};

// Generic storage helpers
function getItem<T>(key: string, defaultValue: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function setItem<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

// --- RAW GETTERS (Internal use to prevent data loss on overwrite) ---
export const getClientsRaw = (): Client[] => getItem(KEYS.CLIENTS, []);
export const getProjectsRaw = (): Project[] => getItem(KEYS.PROJECTS, []);
export const getWorkersRaw = (): Worker[] => getItem(KEYS.WORKERS, []);
export const getMaterialsRaw = (): Material[] => getItem(KEYS.MATERIALS, []);
export const getMaterialTransactionsRaw = (): MaterialTransaction[] => getItem(KEYS.MATERIAL_TRANSACTIONS, []);
export const getProjectExpensesRaw = (): ProjectExpense[] => getItem(KEYS.PROJECT_EXPENSES, []);
export const getReportsRaw = (): Report[] => getItem(KEYS.REPORTS, []);
export const getProjectAssignmentsRaw = (): ProjectAssignment[] => getItem(KEYS.PROJECT_ASSIGNMENTS, []);
export const getUsersRaw = (): User[] => getItem(KEYS.USERS, []);

// User management (Synchronous token decoding for current session)
export const getAuthenticatedUser = (): User | null => {
  const token = localStorage.getItem(KEYS.TOKEN);
  if (!token) return null;
  const payload = decodeTokenPayload(token);
  if (!payload) return null;
  
  const users = getUsersRaw();
  const user = users.find(u => u.id === payload.userId);
  if (!user || user.status === 'Inactive') return null;
  return user;
};

export const getCurrentUser = (): User | null => getAuthenticatedUser();
export const setCurrentUser = (user: User | null): void => {
  // Mock login handles token creation, this is kept for context compatibility.
};
export const logout = (): void => {
  localStorage.removeItem(KEYS.TOKEN);
};

// Users admin management
export const getUsers = (): User[] => getUsersRaw();
export const setUsers = (users: User[]): void => setItem(KEYS.USERS, users);
export const addUser = (user: User): void => {
  const users = getUsersRaw();
  users.push(user);
  setUsers(users);
};
export const updateUser = (id: string, updates: Partial<User>): void => {
  const users = getUsersRaw();
  const index = users.findIndex(u => u.id === id);
  if (index !== -1) {
    users[index] = { ...users[index], ...updates };
    setUsers(users);
  }
};
export const deleteUser = (id: string): void => {
  setUsers(getUsersRaw().filter(u => u.id !== id));
};

// Project Assignments management
export const getProjectAssignments = (): ProjectAssignment[] => getProjectAssignmentsRaw();
export const setProjectAssignments = (assignments: ProjectAssignment[]): void => setItem(KEYS.PROJECT_ASSIGNMENTS, assignments);
export const assignProject = (projectId: string, engineerId: string): void => {
  const assignments = getProjectAssignmentsRaw();
  if (!assignments.some(a => a.projectId === projectId && a.engineerId === engineerId)) {
    assignments.push({ projectId, engineerId });
    setProjectAssignments(assignments);
  }
};
export const unassignProject = (projectId: string, engineerId: string): void => {
  const assignments = getProjectAssignmentsRaw().filter(a => !(a.projectId === projectId && a.engineerId === engineerId));
  setProjectAssignments(assignments);
};

// --- ROLE-BASED FILTERED GETTERS (Main Data Boundary) ---

// Clients
export const getClients = (): Client[] => {
  const allClients = getClientsRaw();
  const user = getAuthenticatedUser();
  if (!user) return [];
  if (user.role === 'Client') {
    return allClients.filter(c => c.id === user.clientId);
  }
  if (user.role === 'Site Engineer') {
    // Only see clients assigned to their projects
    const visibleProjClientIds = getProjects().map(p => p.clientId);
    return allClients.filter(c => visibleProjClientIds.includes(c.id));
  }
  return allClients; // Admin
};

export const setClients = (clients: Client[]): void => setItem(KEYS.CLIENTS, clients);
export const addClient = (client: Client): void => {
  const clients = getClientsRaw();
  clients.push(client);
  setClients(clients);
};
export const updateClient = (id: string, updates: Partial<Client>): void => {
  const clients = getClientsRaw();
  const index = clients.findIndex(c => c.id === id);
  if (index !== -1) {
    clients[index] = { ...clients[index], ...updates };
    setClients(clients);
  }
};
export const deleteClient = (id: string): void => {
  setClients(getClientsRaw().filter(c => c.id !== id));
};

// Projects
export const getProjects = (): Project[] => {
  const allProjects = getProjectsRaw();
  const user = getAuthenticatedUser();
  if (!user) return [];
  if (user.role === 'Client') {
    return allProjects.filter(p => p.clientId === user.clientId);
  }
  if (user.role === 'Site Engineer') {
    const assignments = getProjectAssignmentsRaw();
    const assignedProjIds = assignments
      .filter(a => a.engineerId === user.id)
      .map(a => a.projectId);
    return allProjects.filter(p => assignedProjIds.includes(p.id));
  }
  return allProjects; // Admin
};

export const setProjects = (projects: Project[]): void => setItem(KEYS.PROJECTS, projects);
export const addProject = (project: Project): void => {
  const projects = getProjectsRaw();
  projects.push(project);
  setProjects(projects);
};
export const updateProject = (id: string, updates: Partial<Project>): void => {
  const projects = getProjectsRaw();
  const index = projects.findIndex(p => p.id === id);
  if (index !== -1) {
    projects[index] = { ...projects[index], ...updates };
    setProjects(projects);
  }
};
export const deleteProject = (id: string): void => {
  setProjects(getProjectsRaw().filter(p => p.id !== id));
};

// Workers
export const getWorkers = (): Worker[] => {
  const allWorkers = getWorkersRaw();
  const user = getAuthenticatedUser();
  if (!user) return [];
  if (user.role === 'Client') {
    return []; // Clients cannot view staff lists
  }
  if (user.role === 'Site Engineer') {
    const visibleProjIds = getProjects().map(p => p.id);
    return allWorkers.filter(w => visibleProjIds.includes(w.siteId));
  }
  return allWorkers; // Admin
};

export const setWorkers = (workers: Worker[]): void => setItem(KEYS.WORKERS, workers);
export const addWorker = (worker: Worker): void => {
  const workers = getWorkersRaw();
  workers.push(worker);
  setWorkers(workers);
};
export const updateWorker = (id: string, updates: Partial<Worker>): void => {
  const workers = getWorkersRaw();
  const index = workers.findIndex(w => w.id === id);
  if (index !== -1) {
    workers[index] = { ...workers[index], ...updates };
    setWorkers(workers);
  }
};
export const deleteWorker = (id: string): void => {
  setWorkers(getWorkersRaw().filter(w => w.id !== id));
};

// Worker Transactions (Full History & Advance Salary Management)
export const getWorkerTransactionsRaw = (): WorkerTransaction[] => getItem(KEYS.WORKER_TRANSACTIONS, []);
export const getWorkerTransactions = (): WorkerTransaction[] => {
  const allTxs = getWorkerTransactionsRaw();
  const user = getAuthenticatedUser();
  if (!user) return [];
  if (user.role === 'Client') return [];
  if (user.role === 'Site Engineer') {
    const visibleProjIds = getProjects().map(p => p.id);
    return allTxs.filter(tx => visibleProjIds.includes(tx.projectId));
  }
  return allTxs; // Admin
};

export const setWorkerTransactions = (txs: WorkerTransaction[]): void => setItem(KEYS.WORKER_TRANSACTIONS, txs);

export const addWorkerTransaction = (tx: WorkerTransaction): void => {
  const txs = getWorkerTransactionsRaw();
  txs.push(tx);
  setWorkerTransactions(txs);

  // Sync labor expense with project expenses if paymentAmount or advanceAmount > 0
  const totalPayout = (tx.paymentAmount || 0) + (tx.advanceAmount || 0);
  if (totalPayout > 0 && tx.projectId) {
    addProjectExpense({
      id: `exp-wrk-${Date.now()}`,
      projectId: tx.projectId,
      amount: totalPayout,
      date: tx.date,
      category: 'Labor',
      subCategory: tx.type,
      description: `${tx.type} for ${tx.workerName} (${tx.salaryPeriod || 'Period'}) - Paid: ₹${tx.paymentAmount || 0}, Advance: ₹${tx.advanceAmount || 0}`,
      workerId: tx.workerId,
      workerName: tx.workerName,
      notes: tx.notes
    });
  }
};

export const deleteWorkerTransaction = (id: string): void => {
  setWorkerTransactions(getWorkerTransactionsRaw().filter(t => t.id !== id));
};

export const getWorkerFinancialOverview = (workerId: string, projectId?: string) => {
  const txs = getWorkerTransactionsRaw().filter(t => {
    if (t.workerId !== workerId) return false;
    if (projectId && t.projectId && t.projectId !== projectId) return false;
    return true;
  });
  const totalSalaryPaid = txs.reduce((sum, t) => sum + (t.paymentAmount || 0), 0);
  const totalAdvanceReceived = txs.reduce((sum, t) => sum + (t.advanceAmount || 0), 0);
  const totalSalaryAmount = txs.reduce((sum, t) => sum + (t.salaryAmount || 0), 0);
  
  // Active advance pending
  const currentAdvance = Math.max(0, totalAdvanceReceived - totalSalaryPaid);
  // Current balance remaining unpaid
  const currentBalance = Math.max(0, totalSalaryAmount - totalSalaryPaid - totalAdvanceReceived);
  const totalPending = currentBalance;

  return {
    totalSalaryPaid,
    totalAdvanceReceived,
    currentAdvance,
    currentBalance,
    totalPending,
    transactions: txs
  };
};

// Sites
export const getSites = (): Site[] => getItem(KEYS.SITES, []);
export const setSites = (sites: Site[]): void => setItem(KEYS.SITES, sites);

// Materials
export const getMaterials = (): Material[] => {
  const allMaterials = getMaterialsRaw();
  const user = getAuthenticatedUser();
  if (!user) return [];
  if (user.role === 'Client') {
    return []; // Clients cannot see materials
  }
  if (user.role === 'Site Engineer') {
    const visibleProjIds = getProjects().map(p => p.id);
    return allMaterials.filter(m => visibleProjIds.includes(m.siteId));
  }
  return allMaterials; // Admin
};

export const setMaterials = (materials: Material[]): void => setItem(KEYS.MATERIALS, materials);
export const getLowStockMaterials = (): Material[] => {
  return getMaterials().filter(m => m.currentStock <= m.minStock);
};

// Material Transactions
export const getMaterialTransactions = (): MaterialTransaction[] => {
  const allTxs = getMaterialTransactionsRaw();
  const user = getAuthenticatedUser();
  if (!user) return [];
  if (user.role === 'Client') {
    return []; // Clients cannot see materials ledger
  }
  if (user.role === 'Site Engineer') {
    const visibleProjIds = getProjects().map(p => p.id);
    return allTxs.filter(tx => visibleProjIds.includes(tx.projectId));
  }
  return allTxs; // Admin
};

export const setMaterialTransactions = (txs: MaterialTransaction[]): void => setItem(KEYS.MATERIAL_TRANSACTIONS, txs);
export const addMaterialTransaction = (tx: MaterialTransaction): void => {
  const txs = getMaterialTransactionsRaw();
  txs.push(tx);
  setMaterialTransactions(txs);

  // Automatically update stock levels on the Material item
  const materials = getMaterialsRaw();
  const matIndex = materials.findIndex(m => m.id === tx.materialId);
  if (matIndex !== -1) {
    if (tx.type === 'Credit') {
      materials[matIndex].currentStock += tx.quantity;
    } else {
      materials[matIndex].currentStock = Math.max(0, materials[matIndex].currentStock - tx.quantity);
    }
    setMaterials(materials);
  }

  // If this is a credit transaction and has an amount, register it in project expenses as well
  if (tx.type === 'Credit' && tx.amount && tx.amount > 0) {
    addProjectExpense({
      id: `exp-mat-${Date.now()}`,
      projectId: tx.projectId,
      amount: tx.amount,
      date: tx.date,
      category: 'Material',
      description: `Purchased ${tx.quantity} ${tx.unit} of ${tx.materialName} from ${tx.supplierName || 'supplier'}`,
    });
  }
};

export const updateMaterialTransactionStatus = (id: string, status: 'Paid' | 'Pending'): void => {
  const txs = getMaterialTransactionsRaw();
  const index = txs.findIndex(t => t.id === id);
  if (index !== -1) {
    txs[index].status = status;
    setMaterialTransactions(txs);
  }
};

// Project Expenses
export const getProjectExpenses = (): ProjectExpense[] => {
  const allExpenses = getProjectExpensesRaw();
  const user = getAuthenticatedUser();
  if (!user) return [];
  if (user.role === 'Client' || user.role === 'Site Engineer') {
    return []; // Clients & Site Engineers cannot see financial expenses
  }
  return allExpenses; // Admin
};

export const setProjectExpenses = (expenses: ProjectExpense[]): void => setItem(KEYS.PROJECT_EXPENSES, expenses);
export const addProjectExpense = (expense: ProjectExpense): void => {
  const expenses = getProjectExpensesRaw();
  expenses.push(expense);
  setProjectExpenses(expenses);

  // Sync with project spent amount
  const projects = getProjectsRaw();
  const projIndex = projects.findIndex(p => p.id === expense.projectId);
  if (projIndex !== -1) {
    projects[projIndex].spent += expense.amount;
    setProjects(projects);
  }
};
export const deleteProjectExpense = (id: string): void => {
  const expenses = getProjectExpensesRaw();
  const expense = expenses.find(e => e.id === id);
  if (expense) {
    // Subtract from project spent
    const projects = getProjectsRaw();
    const projIndex = projects.findIndex(p => p.id === expense.projectId);
    if (projIndex !== -1) {
      projects[projIndex].spent = Math.max(0, projects[projIndex].spent - expense.amount);
      setProjects(projects);
    }
    setProjectExpenses(expenses.filter(e => e.id !== id));
  }
};

// Attendance
export const getAttendance = (): Attendance[] => getItem(KEYS.ATTENDANCE, []);
export const setAttendance = (attendance: Attendance[]): void => setItem(KEYS.ATTENDANCE, attendance);

// Payments
export const getPayments = (): Payment[] => getItem(KEYS.PAYMENTS, []);
export const setPayments = (payments: Payment[]): void => setItem(KEYS.PAYMENTS, payments);

// Reports
export const getReports = (): Report[] => {
  const allReports = getReportsRaw();
  const user = getAuthenticatedUser();
  if (!user) return [];
  if (user.role === 'Client') {
    // Clients only see progress reports of their projects
    const visibleProjIds = getProjects().map(p => p.id);
    return allReports.filter(r => visibleProjIds.includes(r.projectId) && r.type === 'Progress');
  }
  if (user.role === 'Site Engineer') {
    // Site Engineers see progress and safety reports (no financial reports) of their projects
    const visibleProjIds = getProjects().map(p => p.id);
    return allReports.filter(r => visibleProjIds.includes(r.projectId) && r.type !== 'Financial');
  }
  return allReports; // Admin
};

export const setReports = (reports: Report[]): void => setItem(KEYS.REPORTS, reports);

// Calculate worker salary breakdown
export const calculateWorkerSalaryBreakdown = (worker: Worker) => {
  const type = worker.salaryType || 'Day';
  const amount = worker.salaryAmount || worker.dailyWage || 0;

  let daily = 0;
  let weekly = 0;
  let monthly = 0;

  if (type === 'Day') {
    daily = amount;
    weekly = amount * (worker.daysWorked || 6);
    monthly = amount * 26;
  } else if (type === 'Week') {
    weekly = amount;
    daily = Math.round(amount / 6);
    monthly = Math.round((amount / 6) * 26);
  } else if (type === 'Month') {
    monthly = amount;
    daily = Math.round(amount / 26);
    weekly = Math.round((amount / 26) * 6);
  }

  return { daily, weekly, monthly, type, amount };
};

// Initialize demo data
export const initializeDemoData = (): void => {
  // Clear any old data models to avoid TS schema mismatches
  if (!localStorage.getItem(KEYS.INITIALIZED)) {
    localStorage.removeItem('cpr_initialized'); 
    localStorage.removeItem('cpr_initialized_v2'); 
    localStorage.removeItem('cpr_initialized_v3'); 
    localStorage.removeItem('cpr_initialized_v4'); 
    localStorage.removeItem('cpr_initialized_v5');
  } else {
    return;
  }

  const demoClients: Client[] = [
    { id: 'client-1', name: 'Elite Realty Corp', phone: '9876543201' },
    { id: 'client-2', name: 'Apex Infrastructure Group', phone: '9876543202' },
    { id: 'client-3', name: 'Starlight Retail Ventures', phone: '9876543203' },
    { id: 'client-4', name: 'Greenfield Housing Association', phone: '9876543204' },
  ];

  const demoSites: Site[] = [
    { id: 'site-1', name: 'Downtown Tower Site', address: '123 Main St, City Center', projectId: 'proj-1' },
    { id: 'site-2', name: 'Riverside Complex Site', address: '456 River Rd, Waterfront', projectId: 'proj-2' },
    { id: 'site-3', name: 'Industrial Park Site', address: '789 Factory Lane, Industrial Zone', projectId: 'proj-3' },
    { id: 'site-4', name: 'Sunset Villas Site', address: '321 Sunset Blvd, Suburbs', projectId: 'proj-4' },
  ];

  const demoProjects: Project[] = [
    {
      id: 'proj-1',
      name: 'Downtown Office Tower',
      type: 'Commercial',
      status: 'Active',
      progress: 65,
      startDate: '2026-01-15',
      endDate: '2026-12-30',
      budget: 10000000, // ₹1,00,00,000 (1 Crore)
      spent: 470500, // ₹4,70,500
      siteId: 'site-1',
      managerId: 'user-engineer-mike',
      location: '123 Main St, City Center',
      totalSqFt: 45000,
      clientId: 'client-1',
      assignedWorkers: ['work-1', 'work-2', 'work-8'],
      siteImages: [],
      stage: 'In Progress',
      milestones: [
        { id: 'm-1-1', title: 'Site Excavation', dueDate: '2026-02-15', status: 'Completed' },
        { id: 'm-1-2', title: 'Pour Foundation Concrete', dueDate: '2026-04-10', status: 'Completed' },
        { id: 'm-1-3', title: 'Framing & Structural Steel', dueDate: '2026-08-30', status: 'Pending' },
        { id: 'm-1-4', title: 'Electrical & Plumbing Rough-ins', dueDate: '2026-10-15', status: 'Pending' },
        { id: 'm-1-5', title: 'Interior Drywall & Finishing', dueDate: '2026-12-10', status: 'Pending' }
      ],
      documents: [
        { id: 'doc-1-1', title: 'Architectural Blueprints V2', fileType: 'PDF', uploadDate: '2026-01-20', fileSize: '18.4 MB' },
        { id: 'doc-1-2', title: 'Zoning Permit Approved', fileType: 'PDF', uploadDate: '2026-02-05', fileSize: '2.1 MB' },
        { id: 'doc-1-3', title: 'Structural Safety Clearance', fileType: 'PDF', uploadDate: '2026-05-18', fileSize: '4.7 MB' }
      ]
    },
    {
      id: 'proj-2',
      name: 'Riverside Apartments',
      type: 'Residential',
      status: 'Active',
      progress: 40,
      startDate: '2026-03-01',
      endDate: '2026-11-15',
      budget: 8500000,
      spent: 71100,
      siteId: 'site-2',
      managerId: 'user-engineer-dave',
      location: '456 River Rd, Waterfront',
      totalSqFt: 22000,
      clientId: 'client-2',
      assignedWorkers: ['work-3', 'work-4'],
      siteImages: [],
      stage: 'In Progress',
      milestones: [
        { id: 'm-2-1', title: 'Permit Approval & Site Clearing', dueDate: '2026-03-15', status: 'Completed' },
        { id: 'm-2-2', title: 'Foundation Poured', dueDate: '2026-06-01', status: 'Completed' },
        { id: 'm-2-3', title: 'Masonry & Wall Framing', dueDate: '2026-08-15', status: 'Pending' },
        { id: 'm-2-4', title: 'Roofing Installation', dueDate: '2026-09-30', status: 'Pending' }
      ],
      documents: [
        { id: 'doc-2-1', title: 'Riverside Elevation Plans', fileType: 'PDF', uploadDate: '2026-03-05', fileSize: '12.8 MB' },
        { id: 'doc-2-2', title: 'Soil Compaction Report', fileType: 'PDF', uploadDate: '2026-03-22', fileSize: '3.5 MB' }
      ]
    },
    {
      id: 'proj-3',
      name: 'Manufacturing Plant',
      type: 'Industrial',
      status: 'Pending',
      progress: 10,
      startDate: '2026-06-01',
      endDate: '2027-06-30',
      budget: 25000000,
      spent: 150000,
      siteId: 'site-3',
      managerId: 'user-engineer-mike',
      location: '789 Factory Lane, Industrial Zone',
      totalSqFt: 120000,
      clientId: 'client-3',
      assignedWorkers: ['work-5', 'work-6'],
      siteImages: [],
      stage: 'Planning',
      milestones: [
        { id: 'm-3-1', title: 'Zoning & Environmental Clearances', dueDate: '2026-07-15', status: 'Pending' },
        { id: 'm-3-2', title: 'Procurement of Steel Framing', dueDate: '2026-09-01', status: 'Pending' },
        { id: 'm-3-3', title: 'Groundbreaking Excavation', dueDate: '2026-10-15', status: 'Pending' }
      ],
      documents: [
        { id: 'doc-3-1', title: 'Environmental Impact Study', fileType: 'PDF', uploadDate: '2026-06-05', fileSize: '8.2 MB' },
        { id: 'doc-3-2', title: 'Industrial Plant Layout Schema', fileType: 'DXF', uploadDate: '2026-06-12', fileSize: '31.0 MB' }
      ]
    },
  ];

  const demoWorkers: Worker[] = [
    { id: 'work-1', name: 'John Smith', role: 'Foreman', salaryType: 'Week', salaryAmount: 3500, dailyWage: 583, daysWorked: 6, phone: '9876543210', address: '12 Oak Ave, Midtown', status: 'Active', siteId: 'proj-1' },
    { id: 'work-2', name: 'Mike Johnson', role: 'Electrician', salaryType: 'Week', salaryAmount: 3000, dailyWage: 500, daysWorked: 6, phone: '9876543211', address: '34 Pine Rd, Northside', status: 'Active', siteId: 'proj-1' },
    { id: 'work-3', name: 'David Brown', role: 'Plumber', salaryType: 'Day', salaryAmount: 600, dailyWage: 600, daysWorked: 5, phone: '9876543212', address: '56 Elm St, West End', status: 'Active', siteId: 'proj-2' },
    { id: 'work-4', name: 'James Wilson', role: 'Carpenter', salaryType: 'Week', salaryAmount: 2800, dailyWage: 467, daysWorked: 6, phone: '9876543213', address: '78 Maple Dr, Eastside', status: 'Active', siteId: 'proj-2' },
    { id: 'work-5', name: 'Robert Davis', role: 'Mason', salaryType: 'Month', salaryAmount: 18000, dailyWage: 692, daysWorked: 6, phone: '9876543214', address: '90 Cedar Lane, Industrial Hills', status: 'Active', siteId: 'proj-3' },
    { id: 'work-6', name: 'William Martinez', role: 'Welder', salaryType: 'Day', salaryAmount: 700, dailyWage: 700, daysWorked: 5, phone: '9876543215', address: '11 Birch Blvd, Riverton', status: 'Active', siteId: 'proj-3' },
    { id: 'work-7', name: 'Thomas Garcia', role: 'Laborer', salaryType: 'Week', salaryAmount: 2400, dailyWage: 400, daysWorked: 6, phone: '9876543216', address: '22 Willow Court, Sunset Valley', status: 'Active', siteId: 'proj-4' },
    { id: 'work-8', name: 'Charles Rodriguez', role: 'Heavy Equipment Operator', salaryType: 'Month', salaryAmount: 25000, dailyWage: 961, daysWorked: 5, phone: '9876543217', address: '44 Spruce Circle, Heights', status: 'Inactive', siteId: 'proj-1' },
  ];

  const demoWorkerTransactions: WorkerTransaction[] = [
    {
      id: 'wtx-1',
      workerId: 'work-2',
      workerName: 'Mike Johnson',
      projectId: 'proj-1',
      date: '2026-08-26',
      type: 'Advance Payment',
      salaryType: 'Week',
      salaryPeriod: '26 Aug 2026',
      salaryAmount: 3000,
      advanceAmount: 1000,
      paymentAmount: 1000,
      remainingBalance: 2000,
      status: 'Paid',
      notes: 'Advance given for medical emergency',
    },
    {
      id: 'wtx-2',
      workerId: 'work-2',
      workerName: 'Mike Johnson',
      projectId: 'proj-1',
      date: '2026-08-20',
      type: 'Weekly Settlement',
      salaryType: 'Week',
      salaryPeriod: 'Week 33 (14-20 Aug)',
      salaryAmount: 3000,
      advanceAmount: 0,
      paymentAmount: 3000,
      remainingBalance: 0,
      status: 'Paid',
      notes: 'Week completed settlement',
    },
    {
      id: 'wtx-3',
      workerId: 'work-1',
      workerName: 'John Smith',
      projectId: 'proj-1',
      date: '2026-08-25',
      type: 'Advance Payment',
      salaryType: 'Week',
      salaryPeriod: '25 Aug 2026',
      salaryAmount: 3500,
      advanceAmount: 1000,
      paymentAmount: 1000,
      remainingBalance: 2500,
      status: 'Paid',
      notes: 'Advance given for equipment purchases',
    },
    {
      id: 'wtx-4',
      workerId: 'work-3',
      workerName: 'David Brown',
      projectId: 'proj-2',
      date: '2026-08-24',
      type: 'Daily Payout',
      salaryType: 'Day',
      salaryPeriod: '24 Aug 2026',
      salaryAmount: 600,
      advanceAmount: 0,
      paymentAmount: 600,
      remainingBalance: 0,
      status: 'Paid',
      notes: 'Daily wage payout',
    },
  ];

  const demoMaterials: Material[] = [
    { id: 'mat-1', name: 'Cement', unit: 'bags', currentStock: 150, minStock: 200, siteId: 'proj-1' },
    { id: 'mat-2', name: 'Steel Rods', unit: 'tons', currentStock: 25, minStock: 20, siteId: 'proj-1' },
    { id: 'mat-3', name: 'Bricks', unit: 'pallets', currentStock: 30, minStock: 50, siteId: 'proj-2' },
    { id: 'mat-4', name: 'Sand', unit: 'CFT', currentStock: 100, minStock: 80, siteId: 'proj-2' },
    { id: 'mat-5', name: 'Concrete Mix', unit: 'bags', currentStock: 75, minStock: 100, siteId: 'proj-3' },
    { id: 'mat-6', name: 'Lumber', unit: 'board feet', currentStock: 5000, minStock: 3000, siteId: 'proj-4' },
  ];

  const demoMaterialTransactions: MaterialTransaction[] = [
    {
      id: 'tx-1',
      materialId: 'mat-1',
      materialName: 'Cement',
      projectId: 'proj-1',
      type: 'Credit',
      quantity: 250,
      unit: 'bags',
      rate: 360,
      supplierName: 'ABC Building Supplies',
      amount: 90000,
      date: '2026-08-18',
      dayOfWeek: 'Tuesday',
      status: 'Paid',
      notes: 'UltraTech OPC 53 Grade Cement',
    },
    {
      id: 'tx-2',
      materialId: 'mat-2',
      materialName: 'Steel Rods',
      projectId: 'proj-1',
      type: 'Credit',
      quantity: 2,
      unit: 'tons',
      rate: 60000,
      supplierName: 'JSW Steel Dealer',
      amount: 120000,
      date: '2026-08-22',
      dayOfWeek: 'Saturday',
      status: 'Paid',
      notes: 'FE 550 TMT Bars',
    },
    {
      id: 'tx-3',
      materialId: 'mat-4',
      materialName: 'Sand',
      projectId: 'proj-2',
      type: 'Credit',
      quantity: 1000,
      unit: 'CFT',
      rate: 60,
      supplierName: 'Kaveri Sand Traders',
      amount: 60000,
      date: '2026-08-14',
      dayOfWeek: 'Friday',
      status: 'Paid',
      notes: 'River sand washing cleared',
    },
  ];

  const demoProjectExpenses: ProjectExpense[] = [
    // Material Expenses
    { id: 'exp-mat-1', projectId: 'proj-1', amount: 200000, date: '2026-08-15', category: 'Material', subCategory: 'Bricks', description: 'Purchased 50,000 Bricks', materialName: 'Bricks', quantity: 50000, unit: 'pcs', rate: 4, vendor: 'Surya Bricks Mfg', notes: 'First quality red clay bricks' },
    { id: 'exp-mat-2', projectId: 'proj-1', amount: 90000, date: '2026-08-18', category: 'Material', subCategory: 'Cement', description: 'Purchased 250 bags Cement', materialName: 'Cement', quantity: 250, unit: 'bags', rate: 360, vendor: 'ABC Building Supplies', notes: 'UltraTech OPC 53 Grade' },
    { id: 'exp-mat-3', projectId: 'proj-1', amount: 120000, date: '2026-08-22', category: 'Material', subCategory: 'Steel', description: 'Purchased 2 tons Steel', materialName: 'Steel', quantity: 2, unit: 'tons', rate: 60000, vendor: 'JSW Steel Dealer', notes: 'FE 550 TMT Bars' },
    { id: 'exp-mat-4', projectId: 'proj-2', amount: 60000, date: '2026-08-14', category: 'Material', subCategory: 'Sand', description: 'Purchased 1,000 CFT Sand', materialName: 'Sand', quantity: 1000, unit: 'CFT', rate: 60, vendor: 'Kaveri Sand Traders', notes: 'Clean river sand' },

    // Worker / Labor Expenses
    { id: 'exp-wrk-1', projectId: 'proj-1', amount: 3000, date: '2026-08-20', category: 'Labor', subCategory: 'Weekly Settlement', description: 'Weekly settlement for Mike Johnson', workerId: 'work-2', workerName: 'Mike Johnson', notes: 'Week completed' },
    { id: 'exp-wrk-2', projectId: 'proj-1', amount: 1000, date: '2026-08-26', category: 'Labor', subCategory: 'Advance Payment', description: 'Advance payment to Mike Johnson', workerId: 'work-2', workerName: 'Mike Johnson', notes: 'Advance given for medical emergency' },
    { id: 'exp-wrk-3', projectId: 'proj-1', amount: 1000, date: '2026-08-25', category: 'Labor', subCategory: 'Advance Payment', description: 'Advance payment to John Smith', workerId: 'work-1', workerName: 'John Smith', notes: 'Advance given for equipment' },
    { id: 'exp-wrk-4', projectId: 'proj-2', amount: 600, date: '2026-08-24', category: 'Labor', subCategory: 'Daily Payout', description: 'Daily payout for David Brown', workerId: 'work-3', workerName: 'David Brown', notes: 'Plumbing work' },

    // Other Expenses (Tea/Food, Transportation, Equipment, Custom)
    { id: 'exp-oth-1', projectId: 'proj-1', amount: 4500, date: '2026-08-24', category: 'Tea/Food', subCategory: 'Tea / Food Expenses', description: 'Site staff daily tea and snacks allowance', quantity: 45, unit: 'servings', rate: 100, notes: 'Daily tea and biscuits for site crew' },
    { id: 'exp-oth-2', projectId: 'proj-1', amount: 15000, date: '2026-08-21', category: 'Transportation', subCategory: 'Transportation', description: 'Tipper truck logistics for sand transport', vehicleDetails: 'Volvo Dumper MH-12-AB-4321', notes: 'Quarry to site delivery' },
    { id: 'exp-oth-3', projectId: 'proj-1', amount: 36000, date: '2026-08-10', category: 'Equipment', subCategory: 'Equipment', description: 'JCB Crane monthly rental', vendor: 'Mahindra Heavy Tools', notes: 'Site excavation & lifting' },
    { id: 'exp-oth-4', projectId: 'proj-2', amount: 2500, date: '2026-08-25', category: 'Tea/Food', subCategory: 'Tea / Food Expenses', description: 'Concrete pouring team lunch allowance', notes: 'Special overtime food' },
    { id: 'exp-oth-5', projectId: 'proj-2', amount: 8000, date: '2026-08-22', category: 'Other', subCategory: 'Safety PPE Kit', description: 'Safety helmets and harness kits purchase', vendor: 'SafeShield Equipments', notes: 'PPE kit for site safety compliance' },
  ];

  setClients(demoClients);
  setSites(demoSites);
  setProjects(demoProjects);
  setWorkers(demoWorkers);
  setWorkerTransactions(demoWorkerTransactions);
  setMaterials(demoMaterials);
  setMaterialTransactions(demoMaterialTransactions);
  setProjectExpenses(demoProjectExpenses);
  setAttendance([]);
  setPayments([]);
  
  // Create a default report for each project
  const demoReports: Report[] = [
    {
      id: 'rep-1',
      projectId: 'proj-1',
      title: 'Monthly Progress Report - Downtown Tower',
      content: 'Structure completed up to 12th floor. Electrical and plumbing rough-ins are in progress on lower floors.',
      date: '2026-06-01',
      type: 'Progress',
      uploadedBy: 'Mike Chen',
    },
    {
      id: 'rep-2',
      projectId: 'proj-1',
      title: 'Financial Budget Audit Q2',
      content: 'Budget utilization is in line with project timeline. Pending bills for cement are awaiting approval.',
      date: '2026-06-10',
      type: 'Financial',
      uploadedBy: 'Admin User',
    },
    {
      id: 'rep-3',
      projectId: 'proj-2',
      title: 'Safety Inspection Report',
      content: 'Site inspection completed. Scaffold safety harness checks passed. Minor clean-up needed on site B.',
      date: '2026-06-14',
      type: 'Safety',
      uploadedBy: 'Dave Patterson',
    },
    {
      id: 'rep-4',
      projectId: 'proj-1',
      title: 'Structural Inspections Cleared',
      content: 'Foundation and steel framing up to 12th floor officially inspected and cleared by the municipal code inspector. Concrete strength checks passed. Drywall delivery scheduled for Monday.',
      date: '2026-06-15',
      type: 'Progress',
      uploadedBy: 'Mike Chen',
    },
    {
      id: 'rep-5',
      projectId: 'proj-1',
      title: 'Admin Site Walkthrough & Review',
      content: 'Conducted walkthrough with the client representatives from Elite Realty. Expressed satisfaction with speed and adherence to safety guidelines. Proceeding with framing phase.',
      date: '2026-06-16',
      type: 'Progress',
      uploadedBy: 'Admin User',
    },
    {
      id: 'rep-6',
      projectId: 'proj-2',
      title: 'Wall Masonry In Progress',
      content: 'Bricklaying and wall framing in building B have commenced. Material deliveries (bricks and sand) arrived safely on site. Plumbing rough-ins scheduled next.',
      date: '2026-06-16',
      type: 'Progress',
      uploadedBy: 'Dave Patterson',
    },
  ];
  setReports(demoReports);

  // Seed secure users
  const demoUsers: User[] = [
    {
      id: 'user-admin',
      name: 'Admin User',
      email: 'admin@cprconstruction.com',
      role: 'Admin',
      password: '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9', // admin123
      status: 'Active',
    },
    {
      id: 'user-engineer-mike',
      name: 'Mike Chen',
      email: 'mike@cprconstruction.com',
      role: 'Site Engineer',
      password: '80ca306ac6e68366dd0a26125c9647e0c61fac6668cec6016f5fe30fb12e99bd', // engineer123
      status: 'Active',
      engineerId: 'user-engineer-mike',
    },
    {
      id: 'user-engineer-dave',
      name: 'Dave Patterson',
      email: 'dave@cprconstruction.com',
      role: 'Site Engineer',
      password: '80ca306ac6e68366dd0a26125c9647e0c61fac6668cec6016f5fe30fb12e99bd', // engineer123
      status: 'Active',
      engineerId: 'user-engineer-dave',
    },
    {
      id: 'user-client-elite',
      name: 'Elite Realty Corp Owner',
      email: 'contact@eliterealty.com',
      role: 'Client',
      password: '186474c1f2c2f735a54c2cf82ee8e87f2a5cd30940e280029363fecedfc5328c', // client123
      status: 'Active',
      clientId: 'client-1',
    },
    {
      id: 'user-client-apex',
      name: 'Apex Infrastructure Group Owner',
      email: 'contact@apex.com',
      role: 'Client',
      password: '186474c1f2c2f735a54c2cf82ee8e87f2a5cd30940e280029363fecedfc5328c', // client123
      status: 'Active',
      clientId: 'client-2',
    },
  ];

  // Seed default project assignments
  const demoAssignments: ProjectAssignment[] = [
    { projectId: 'proj-1', engineerId: 'user-engineer-mike' },
    { projectId: 'proj-3', engineerId: 'user-engineer-mike' },
    { projectId: 'proj-2', engineerId: 'user-engineer-dave' },
    { projectId: 'proj-4', engineerId: 'user-engineer-dave' },
  ];

  setUsers(demoUsers);
  setProjectAssignments(demoAssignments);
  
  localStorage.setItem(KEYS.INITIALIZED, 'true');
};

// Demo user credentials for display on login screen
export const DEMO_USERS = {
  admin: {
    email: 'admin@cprconstruction.com',
    password: 'admin123',
    role: 'Admin',
  },
  engineer: {
    email: 'mike@cprconstruction.com',
    password: 'engineer123',
    role: 'Site Engineer',
  },
  client: {
    email: 'contact@eliterealty.com',
    password: 'client123',
    role: 'Client (Elite Realty Corp)',
  },
};

