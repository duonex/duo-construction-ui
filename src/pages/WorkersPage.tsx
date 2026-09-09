import { useState, useMemo } from 'react';
import { 
  Plus, Pencil, Trash2, X, Search, Phone, MapPin, Briefcase, 
  Calendar, CreditCard, History, UserCheck, Filter, ArrowUpRight, ArrowDownRight, 
  CheckCircle2, Clock, Eye, AlertCircle, TrendingUp, IndianRupee, Layers
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { 
  Worker, 
  WorkerTransaction,
  getWorkers, 
  addWorker, 
  updateWorker, 
  deleteWorker, 
  calculateWorkerSalaryBreakdown, 
  getProjects,
  getWorkerTransactions,
  addWorkerTransaction,
  deleteWorkerTransaction,
  getWorkerFinancialOverview
} from '@/lib/storage';
import { formatRupee } from '@/lib/utils';

const workerRoles = [
  'Foreman',
  'Mason',
  'Electrician',
  'Plumber',
  'Carpenter',
  'Painter',
  'Welder',
  'Laborer',
  'Heavy Equipment Operator',
  'Custom Type'
] as const;

export default function WorkersPage() {
  const { user } = useAuth();
  const userRole = user?.role || 'Client';
  const [workers, setWorkers] = useState<Worker[]>(getWorkers());
  const [transactions, setTransactions] = useState<WorkerTransaction[]>(getWorkerTransactions());
  const [projects] = useState(getProjects());

  // Modals & Active Views
  const [isWorkerModalOpen, setIsWorkerModalOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);
  
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false);
  const [advanceWorker, setAdvanceWorker] = useState<Worker | null>(null);

  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [selectedWorkerForHistory, setSelectedWorkerForHistory] = useState<Worker | null>(null);

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterProject, setFilterProject] = useState<string>('');
  const [filterSalaryType, setFilterSalaryType] = useState<string>('');

  // Refresh helper
  const refreshData = () => {
    setWorkers(getWorkers());
    setTransactions(getWorkerTransactions());
  };

  const filteredWorkers = useMemo(() => {
    return workers.filter(worker => {
      const matchesSearch = worker.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            worker.role.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            (worker.phone && worker.phone.includes(searchTerm)) ||
                            (worker.address && worker.address.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesStatus = !filterStatus || worker.status === filterStatus;
      const matchesProject = !filterProject || worker.siteId === filterProject;
      const matchesSalaryType = !filterSalaryType || worker.salaryType === filterSalaryType;

      return matchesSearch && matchesStatus && matchesProject && matchesSalaryType;
    });
  }, [workers, searchTerm, filterStatus, filterProject, filterSalaryType]);

  const handleSaveWorker = (workerData: Omit<Worker, 'id'>) => {
    if (editingWorker) {
      updateWorker(editingWorker.id, workerData);
    } else {
      const newWorker: Worker = {
        ...workerData,
        id: `work-${Date.now()}`,
      };
      addWorker(newWorker);
    }
    refreshData();
    setIsWorkerModalOpen(false);
    setEditingWorker(null);
  };

  const handleDeleteWorker = (id: string) => {
    if (window.confirm('Are you sure you want to delete this worker? All records will be removed.')) {
      deleteWorker(id);
      refreshData();
    }
  };

  const handleEditWorker = (worker: Worker) => {
    setEditingWorker(worker);
    setIsWorkerModalOpen(true);
  };

  const handleOpenAdvance = (worker: Worker) => {
    setAdvanceWorker(worker);
    setIsAdvanceModalOpen(true);
  };

  const handleOpenHistory = (worker: Worker) => {
    setSelectedWorkerForHistory(worker);
    setIsHistoryModalOpen(true);
  };

  const getProjectName = (projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    return project?.name || 'Unassigned / Available';
  };

  // Overall Financial Statistics for Workers
  const stats = useMemo(() => {
    let totalAdvances = 0;
    let totalPaid = 0;
    let totalPendingBalance = 0;

    workers.forEach(w => {
      const overview = getWorkerFinancialOverview(w.id);
      totalAdvances += overview.totalAdvanceReceived;
      totalPaid += overview.totalSalaryPaid;
      totalPendingBalance += overview.totalPending;
    });

    return {
      totalWorkers: workers.length,
      activeWorkers: workers.filter(w => w.status === 'Active').length,
      totalAdvances,
      totalPaid,
      totalPendingBalance,
    };
  }, [workers, transactions]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <Briefcase className="w-6 h-6 text-primary" />
            Worker & Workforce Management
          </h1>
          <p className="text-muted-foreground text-sm">
            Manage worker profiles, salary structures (Day/Week/Month), advance payments, and transaction history
          </p>
        </div>
        {userRole !== 'Site Engineer' && (
          <button
            onClick={() => {
              setEditingWorker(null);
              setIsWorkerModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition-all shadow-md shadow-primary/20"
          >
            <Plus className="w-4 h-4" />
            Add Worker
          </button>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="stats-card">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Total Workforce</p>
              <p className="text-2xl font-bold text-foreground mt-1">{stats.totalWorkers}</p>
            </div>
            <div className="p-2 bg-primary/10 rounded-xl text-primary">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-emerald-600 font-semibold mt-3 flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
            {stats.activeWorkers} Active on Sites
          </p>
        </div>

        <div className="stats-card">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Total Advances Given</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{formatRupee(stats.totalAdvances)}</p>
            </div>
            <div className="p-2 bg-amber-500/10 rounded-xl text-amber-600">
              <CreditCard className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-3">Total recorded advance payments</p>
        </div>

        <div className="stats-card">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Total Salary Paid</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{formatRupee(stats.totalPaid)}</p>
            </div>
            <div className="p-2 bg-emerald-500/10 rounded-xl text-emerald-600">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-3">Disbursed salary settlements</p>
        </div>

        <div className="stats-card">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Pending Balance</p>
              <p className="text-2xl font-bold text-primary mt-1">{formatRupee(stats.totalPendingBalance)}</p>
            </div>
            <div className="p-2 bg-primary/10 rounded-xl text-primary">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-3">Cumulative worker balances</p>
        </div>
      </div>

      {/* Search & Filters Bar */}
      <div className="flex flex-col md:flex-row gap-3 bg-card p-4 rounded-xl border border-border shadow-sm">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by worker name, role, phone, address..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <select
            value={filterProject}
            onChange={(e) => setFilterProject(e.target.value)}
            className="px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none text-muted-foreground"
          >
            <option value="">All Projects</option>
            {projects.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <select
            value={filterSalaryType}
            onChange={(e) => setFilterSalaryType(e.target.value)}
            className="px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none text-muted-foreground"
          >
            <option value="">All Salary Types</option>
            <option value="Day">Daily</option>
            <option value="Week">Weekly</option>
            <option value="Month">Monthly</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none text-muted-foreground"
          >
            <option value="">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Workers Table */}
      <div className="stats-card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr className="bg-muted/50 border-b border-border">
                <th className="pl-6 py-3.5 text-left text-xs font-semibold text-muted-foreground uppercase">Worker Details</th>
                <th className="py-3.5 text-left text-xs font-semibold text-muted-foreground uppercase">Job / Role</th>
                <th className="py-3.5 text-left text-xs font-semibold text-muted-foreground uppercase">Salary Type & Rate</th>
                <th className="py-3.5 text-left text-xs font-semibold text-muted-foreground uppercase">Assigned Project</th>
                <th className="py-3.5 text-right text-xs font-semibold text-muted-foreground uppercase">Current Advance</th>
                <th className="py-3.5 text-right text-xs font-semibold text-muted-foreground uppercase">Pending Balance</th>
                <th className="py-3.5 text-center text-xs font-semibold text-muted-foreground uppercase">Status</th>
                <th className="pr-6 py-3.5 text-right text-xs font-semibold text-muted-foreground uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredWorkers.map((worker) => {
                const overview = getWorkerFinancialOverview(worker.id);
                const salaryInfo = calculateWorkerSalaryBreakdown(worker);

                return (
                  <tr key={worker.id} className="hover:bg-muted/30 transition-colors">
                    {/* Worker Details */}
                    <td className="pl-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-sm shadow-sm border border-primary/20">
                          {worker.name.charAt(0)}
                        </div>
                        <div>
                          <button
                            onClick={() => handleOpenHistory(worker)}
                            className="font-semibold text-foreground hover:text-primary transition-colors text-left"
                          >
                            {worker.name}
                          </button>
                          <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                            <span className="flex items-center gap-1">
                              <Phone className="w-3 h-3" />
                              {worker.phone || 'N/A'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-4">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-muted text-foreground border border-border">
                        {worker.role}
                      </span>
                    </td>

                    {/* Salary Type & Rate */}
                    <td className="py-4">
                      <div>
                        <div className="font-semibold text-foreground text-sm flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-bold bg-primary/10 text-primary">
                            {worker.salaryType || 'Day'}
                          </span>
                          {formatRupee(worker.salaryAmount || worker.dailyWage || 0)}
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Est. Weekly: {formatRupee(salaryInfo.weekly)}
                        </p>
                      </div>
                    </td>

                    {/* Project */}
                    <td className="py-4">
                      <span className="text-sm font-medium text-foreground">
                        {getProjectName(worker.siteId)}
                      </span>
                    </td>

                    {/* Current Advance */}
                    <td className="py-4 text-right">
                      <span className={`text-sm font-bold ${overview.currentAdvance > 0 ? 'text-amber-600' : 'text-muted-foreground'}`}>
                        {formatRupee(overview.currentAdvance)}
                      </span>
                    </td>

                    {/* Pending Balance */}
                    <td className="py-4 text-right">
                      <span className={`text-sm font-bold ${overview.currentBalance > 0 ? 'text-primary' : 'text-emerald-600'}`}>
                        {formatRupee(overview.currentBalance)}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="py-4 text-center">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        worker.status === 'Active' ? 'badge-active' : 'badge-inactive'
                      }`}>
                        {worker.status}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="pr-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenAdvance(worker)}
                          title="Give Advance Payment"
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 text-xs font-semibold flex items-center gap-1 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Advance
                        </button>

                        <button
                          onClick={() => handleOpenHistory(worker)}
                          title="View Profile & Full History"
                          className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {userRole !== 'Site Engineer' && (
                          <>
                            <button
                              onClick={() => handleEditWorker(worker)}
                              title="Edit Worker Details"
                              className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteWorker(worker.id)}
                              title="Delete Worker"
                              className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredWorkers.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-muted-foreground">
                    <div className="max-w-xs mx-auto text-center space-y-2">
                      <UserCheck className="w-10 h-10 mx-auto text-muted-foreground/40" />
                      <p className="font-semibold text-foreground">No workers found</p>
                      <p className="text-xs text-muted-foreground">Try clearing filters or search query to find workers.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 1. Worker Add / Edit Modal */}
      {isWorkerModalOpen && (
        <WorkerModal
          worker={editingWorker}
          projects={projects}
          onSave={handleSaveWorker}
          onClose={() => {
            setIsWorkerModalOpen(false);
            setEditingWorker(null);
          }}
        />
      )}

      {/* 2. Advance Salary Modal */}
      {isAdvanceModalOpen && advanceWorker && (
        <AdvanceSalaryModal
          worker={advanceWorker}
          projects={projects}
          onClose={() => {
            setIsAdvanceModalOpen(false);
            setAdvanceWorker(null);
          }}
          onSuccess={() => {
            refreshData();
            setIsAdvanceModalOpen(false);
            setAdvanceWorker(null);
          }}
        />
      )}

      {/* 3. Worker History & Profile Modal */}
      {isHistoryModalOpen && selectedWorkerForHistory && (
        <WorkerHistoryModal
          worker={selectedWorkerForHistory}
          projects={projects}
          transactions={transactions.filter(t => t.workerId === selectedWorkerForHistory.id)}
          onClose={() => {
            setIsHistoryModalOpen(false);
            setSelectedWorkerForHistory(null);
          }}
          onRefresh={refreshData}
        />
      )}
    </div>
  );
}

/* =========================================================================
   1. WORKER MODAL (Add / Edit Worker with Salary Type selection)
   ========================================================================= */
interface WorkerModalProps {
  worker: Worker | null;
  projects: { id: string; name: string }[];
  onSave: (data: Omit<Worker, 'id'>) => void;
  onClose: () => void;
}

function WorkerModal({ worker, projects, onSave, onClose }: WorkerModalProps) {
  const [formData, setFormData] = useState({
    name: worker?.name || '',
    role: worker?.role || workerRoles[0],
    customRole: worker && !workerRoles.includes(worker.role as any) ? worker.role : '',
    salaryType: worker?.salaryType || 'Week' as Worker['salaryType'],
    salaryAmount: worker?.salaryAmount || worker?.dailyWage || 3000,
    daysWorked: worker?.daysWorked || 6,
    phone: worker?.phone || '',
    address: worker?.address || '',
    status: worker?.status || 'Active' as Worker['status'],
    siteId: worker?.siteId || projects[0]?.id || '',
  });

  const isCustomRoleSelected = formData.role === 'Custom Type';
  const effectiveRole = isCustomRoleSelected ? formData.customRole : formData.role;

  // Calculation estimates
  const rates = calculateWorkerSalaryBreakdown({
    ...worker,
    salaryType: formData.salaryType,
    salaryAmount: formData.salaryAmount,
    dailyWage: formData.salaryAmount,
    daysWorked: formData.daysWorked,
  } as Worker);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isCustomRoleSelected && !formData.customRole) {
      alert('Please specify worker role.');
      return;
    }
    if (!formData.name.trim()) {
      alert('Worker name is required.');
      return;
    }

    const { customRole, ...saveData } = formData;
    onSave({
      ...saveData,
      role: effectiveRole,
      dailyWage: rates.daily,
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content max-w-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-primary" />
            {worker ? 'Edit Worker Profile' : 'Register New Worker'}
          </h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">Full Worker Name</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              placeholder="e.g. Rajesh Kumar"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Job / Work Type</label>
              <select
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value as any })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {workerRoles.map(role => (
                  <option key={role} value={role}>{role}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5">Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          {isCustomRoleSelected && (
            <div>
              <label className="block text-sm font-medium mb-1.5">Specify Custom Role</label>
              <input
                type="text"
                required
                value={formData.customRole}
                onChange={(e) => setFormData({ ...formData, customRole: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                placeholder="e.g. Crane Operator, Tile Mason"
              />
            </div>
          )}

          {/* Salary Type & Amount */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-muted/40 rounded-xl border border-border">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">
                Salary Type <span className="text-primary font-bold">*</span>
              </label>
              <select
                value={formData.salaryType}
                onChange={(e) => setFormData({ ...formData, salaryType: e.target.value as any })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/20 font-semibold"
              >
                <option value="Day">Day (Daily Wage)</option>
                <option value="Week">Week (Weekly Salary)</option>
                <option value="Month">Month (Monthly Salary)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">
                Salary Amount (₹) <span className="text-primary font-bold">*</span>
              </label>
              <input
                type="number"
                min="0"
                required
                value={formData.salaryAmount || ''}
                onChange={(e) => setFormData({ ...formData, salaryAmount: parseFloat(e.target.value) || 0 })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/20 font-semibold text-primary"
                placeholder={formData.salaryType === 'Day' ? 'e.g. 500' : formData.salaryType === 'Week' ? 'e.g. 3000' : 'e.g. 18000'}
              />
            </div>
          </div>

          {/* Dynamic Rate Preview */}
          <div className="bg-primary/5 rounded-xl p-3 border border-primary/15 grid grid-cols-3 gap-2 text-center text-sm">
            <div>
              <span className="text-xs text-muted-foreground block font-medium">Daily Rate</span>
              <span className="font-bold text-foreground">{formatRupee(rates.daily)}</span>
            </div>
            <div>
              <span className="text-xs text-muted-foreground block font-medium">Weekly (6 days)</span>
              <span className="font-bold text-foreground">{formatRupee(rates.weekly)}</span>
            </div>
            <div>
              <span className="text-xs text-muted-foreground block font-medium">Monthly (26 days)</span>
              <span className="font-bold text-primary">{formatRupee(rates.monthly)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Phone Number</label>
              <input
                type="tel"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                placeholder="e.g. 9876543210"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5">Assigned Project / Site</label>
              <select
                value={formData.siteId}
                onChange={(e) => setFormData({ ...formData, siteId: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
              >
                <option value="">Unassigned</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Residential Address</label>
            <input
              type="text"
              required
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
              placeholder="e.g. House No. 42, Green Park, City"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-border font-medium hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors shadow-md shadow-primary/20"
            >
              {worker ? 'Update Worker' : 'Register Worker'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* =========================================================================
   2. ADVANCE SALARY MODAL (With Automatic Balance Calculation)
   ========================================================================= */
interface AdvanceSalaryModalProps {
  worker: Worker;
  projects: { id: string; name: string }[];
  onClose: () => void;
  onSuccess: () => void;
}

function AdvanceSalaryModal({ worker, projects, onClose, onSuccess }: AdvanceSalaryModalProps) {
  const [formData, setFormData] = useState({
    salaryType: worker.salaryType || 'Week' as Worker['salaryType'],
    totalSalary: worker.salaryAmount || worker.dailyWage || 3000,
    advanceAmount: 1000,
    advanceDate: new Date().toISOString().split('T')[0],
    salaryPeriod: `Period of ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`,
    advanceNote: '',
    projectId: worker.siteId || projects[0]?.id || '',
  });

  // Automatic Balance Calculation Formula:
  // Remaining Balance = Total Salary − Advance Amount
  const calculatedRemainingBalance = useMemo(() => {
    const total = formData.totalSalary || 0;
    const advance = formData.advanceAmount || 0;
    return Math.max(0, total - advance);
  }, [formData.totalSalary, formData.advanceAmount]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.advanceAmount <= 0) {
      alert('Advance amount must be greater than zero.');
      return;
    }

    const newTransaction: WorkerTransaction = {
      id: `wtx-${Date.now()}`,
      workerId: worker.id,
      workerName: worker.name,
      projectId: formData.projectId,
      date: formData.advanceDate,
      type: 'Advance Payment',
      salaryType: formData.salaryType,
      salaryPeriod: formData.salaryPeriod,
      salaryAmount: formData.totalSalary,
      advanceAmount: formData.advanceAmount,
      paymentAmount: formData.advanceAmount,
      remainingBalance: calculatedRemainingBalance,
      status: 'Paid',
      notes: formData.advanceNote || 'Advance payment given',
    };

    addWorkerTransaction(newTransaction);
    onSuccess();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content max-w-lg" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div>
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-amber-600" />
              Record Advance Salary Payment
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">Worker: <span className="font-bold text-foreground">{worker.name}</span></p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Salary Type</label>
              <select
                value={formData.salaryType}
                onChange={(e) => setFormData({ ...formData, salaryType: e.target.value as any })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none font-medium text-sm"
              >
                <option value="Day">Day</option>
                <option value="Week">Week</option>
                <option value="Month">Month</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5">Salary Period</label>
              <input
                type="text"
                required
                value={formData.salaryPeriod}
                onChange={(e) => setFormData({ ...formData, salaryPeriod: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm"
                placeholder="e.g. Week 34, Aug 2026"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Total Salary (₹)</label>
              <input
                type="number"
                min="0"
                required
                value={formData.totalSalary || ''}
                onChange={(e) => setFormData({ ...formData, totalSalary: parseFloat(e.target.value) || 0 })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none font-semibold text-foreground"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5">Advance Amount (₹)</label>
              <input
                type="number"
                min="1"
                required
                value={formData.advanceAmount || ''}
                onChange={(e) => setFormData({ ...formData, advanceAmount: parseFloat(e.target.value) || 0 })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none font-bold text-amber-600 focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
          </div>

          {/* Automatic Remaining Balance Calculation Card */}
          <div className="bg-amber-500/10 rounded-xl p-4 border border-amber-500/20 space-y-2">
            <div className="flex justify-between items-center text-xs text-amber-800 dark:text-amber-300 font-semibold uppercase tracking-wider">
              <span>Automatic Balance Formula</span>
              <span>Remaining Balance = Total Salary − Advance</span>
            </div>
            <div className="flex justify-between items-center pt-1 border-t border-amber-500/15">
              <span className="text-sm font-medium text-muted-foreground">Calculated Balance Remaining:</span>
              <span className="text-xl font-extrabold text-foreground">
                {formatRupee(calculatedRemainingBalance)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Advance Date</label>
              <input
                type="date"
                required
                value={formData.advanceDate}
                onChange={(e) => setFormData({ ...formData, advanceDate: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5">Project Allocation</label>
              <select
                value={formData.projectId}
                onChange={(e) => setFormData({ ...formData, projectId: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm"
              >
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Advance Reason / Note</label>
            <input
              type="text"
              value={formData.advanceNote}
              onChange={(e) => setFormData({ ...formData, advanceNote: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm"
              placeholder="e.g. Medical emergency, festival advance"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-border font-medium hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2.5 rounded-xl bg-amber-600 text-white font-semibold hover:bg-amber-700 transition-colors shadow-md shadow-amber-600/20"
            >
              Save Advance
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* =========================================================================
   3. WORKER HISTORY & PROFILE MODAL (Immutable ledger with filters)
   ========================================================================= */
interface WorkerHistoryModalProps {
  worker: Worker;
  projects: { id: string; name: string }[];
  transactions: WorkerTransaction[];
  onClose: () => void;
  onRefresh: () => void;
}

function WorkerHistoryModal({ worker, projects, transactions, onClose, onRefresh }: WorkerHistoryModalProps) {
  const [filterType, setFilterType] = useState('');
  const [filterSalaryType, setFilterSalaryType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Settlement Form Modal toggle
  const [isSettlementOpen, setIsSettlementOpen] = useState(false);
  const [settlementData, setSettlementData] = useState({
    type: 'Weekly Settlement' as WorkerTransaction['type'],
    salaryPeriod: `Period ${new Date().toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}`,
    salaryAmount: worker.salaryAmount || worker.dailyWage || 3000,
    advanceDeducted: 0,
    paymentAmount: worker.salaryAmount || worker.dailyWage || 3000,
    date: new Date().toISOString().split('T')[0],
    notes: 'Period settlement completed',
  });

  const overview = getWorkerFinancialOverview(worker.id);
  const salaryInfo = calculateWorkerSalaryBreakdown(worker);

  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      const matchesType = !filterType || t.type === filterType;
      const matchesSalType = !filterSalaryType || t.salaryType === filterSalaryType;
      const matchesStatus = !filterStatus || t.status === filterStatus;
      
      let matchesDate = true;
      if (startDate && t.date < startDate) matchesDate = false;
      if (endDate && t.date > endDate) matchesDate = false;

      return matchesType && matchesSalType && matchesStatus && matchesDate;
    });
  }, [transactions, filterType, filterSalaryType, filterStatus, startDate, endDate]);

  const handleCreateSettlement = (e: React.FormEvent) => {
    e.preventDefault();
    const remaining = Math.max(0, settlementData.salaryAmount - settlementData.paymentAmount - settlementData.advanceDeducted);

    const newTx: WorkerTransaction = {
      id: `wtx-${Date.now()}`,
      workerId: worker.id,
      workerName: worker.name,
      projectId: worker.siteId,
      date: settlementData.date,
      type: settlementData.type,
      salaryType: worker.salaryType || 'Week',
      salaryPeriod: settlementData.salaryPeriod,
      salaryAmount: settlementData.salaryAmount,
      advanceAmount: settlementData.advanceDeducted,
      paymentAmount: settlementData.paymentAmount,
      remainingBalance: remaining,
      status: 'Paid',
      notes: settlementData.notes,
    };

    addWorkerTransaction(newTx);
    onRefresh();
    setIsSettlementOpen(false);
  };

  const getProjectName = (projId: string) => {
    return projects.find(p => p.id === projId)?.name || 'N/A';
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content max-w-4xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border bg-card sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-lg border border-primary/20">
              {worker.name.charAt(0)}
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                {worker.name}
                <span className={`px-2 py-0.5 text-xs rounded-full font-semibold ${
                  worker.status === 'Active' ? 'badge-active' : 'badge-inactive'
                }`}>
                  {worker.status}
                </span>
              </h2>
              <p className="text-xs text-muted-foreground">
                {worker.role} • Phone: {worker.phone} • Project: {getProjectName(worker.siteId)}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Worker Complete Overview Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-muted/40 p-3.5 rounded-xl border border-border">
              <span className="text-xs text-muted-foreground font-medium block">Salary Rate</span>
              <span className="text-base font-bold text-foreground block mt-0.5">
                {formatRupee(worker.salaryAmount || worker.dailyWage || 0)} / {worker.salaryType || 'Day'}
              </span>
            </div>

            <div className="bg-amber-500/10 p-3.5 rounded-xl border border-amber-500/20">
              <span className="text-xs text-amber-800 dark:text-amber-300 font-medium block">Current Advance</span>
              <span className="text-base font-extrabold text-amber-600 block mt-0.5">
                {formatRupee(overview.currentAdvance)}
              </span>
            </div>

            <div className="bg-emerald-500/10 p-3.5 rounded-xl border border-emerald-500/20">
              <span className="text-xs text-emerald-800 dark:text-emerald-300 font-medium block">Total Salary Paid</span>
              <span className="text-base font-extrabold text-emerald-600 block mt-0.5">
                {formatRupee(overview.totalSalaryPaid)}
              </span>
            </div>

            <div className="bg-primary/10 p-3.5 rounded-xl border border-primary/20">
              <span className="text-xs text-primary font-medium block">Total Pending Balance</span>
              <span className="text-base font-extrabold text-primary block mt-0.5">
                {formatRupee(overview.currentBalance)}
              </span>
            </div>
          </div>

          {/* History Header & Add Settlement Action */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-border pb-3">
            <div>
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <History className="w-4 h-4 text-primary" />
                Complete Transaction History
              </h3>
              <p className="text-xs text-muted-foreground">Permanent ledger of salary payouts, advances, and settlements</p>
            </div>

            <button
              onClick={() => setIsSettlementOpen(true)}
              className="px-3 py-1.5 bg-primary text-primary-foreground text-xs font-semibold rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Record Settlement Payout
            </button>
          </div>

          {/* Filters Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-muted/30 p-3 rounded-xl border border-border">
            <div>
              <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Transaction Type</label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
              >
                <option value="">All Types</option>
                <option value="Advance Payment">Advance Payment</option>
                <option value="Weekly Settlement">Weekly Settlement</option>
                <option value="Daily Payout">Daily Payout</option>
                <option value="Monthly Salary">Monthly Salary</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Salary Type</label>
              <select
                value={filterSalaryType}
                onChange={(e) => setFilterSalaryType(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
              >
                <option value="">All Salary Types</option>
                <option value="Day">Day</option>
                <option value="Week">Week</option>
                <option value="Month">Month</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-2 py-1 rounded-lg border border-border bg-background text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-muted-foreground mb-1">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-2 py-1 rounded-lg border border-border bg-background text-xs"
              />
            </div>
          </div>

          {/* Transaction Ledger Table */}
          <div className="overflow-x-auto border border-border rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-muted/70 text-muted-foreground font-semibold border-b border-border">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Salary Period</th>
                  <th className="p-3 text-right">Salary Amt</th>
                  <th className="p-3 text-right">Advance</th>
                  <th className="p-3 text-right">Paid Amt</th>
                  <th className="p-3 text-right">Balance</th>
                  <th className="p-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-muted/20">
                    <td className="p-3 text-muted-foreground whitespace-nowrap">{tx.date}</td>
                    <td className="p-3">
                      <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold ${
                        tx.type === 'Advance Payment' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                      }`}>
                        {tx.type}
                      </span>
                    </td>
                    <td className="p-3 text-foreground">{tx.salaryPeriod}</td>
                    <td className="p-3 text-right font-semibold text-foreground">{formatRupee(tx.salaryAmount)}</td>
                    <td className="p-3 text-right font-bold text-amber-600">{formatRupee(tx.advanceAmount)}</td>
                    <td className="p-3 text-right font-bold text-emerald-600">{formatRupee(tx.paymentAmount)}</td>
                    <td className="p-3 text-right font-bold text-primary">{formatRupee(tx.remainingBalance)}</td>
                    <td className="p-3 text-muted-foreground text-xs max-w-[150px] truncate" title={tx.notes}>
                      {tx.notes || '-'}
                    </td>
                  </tr>
                ))}

                {filteredTransactions.length === 0 && (
                  <tr>
                    <td colSpan={8} className="text-center py-8 text-muted-foreground">
                      No transaction records found for this worker.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Record Settlement Modal Form Overlay */}
          {isSettlementOpen && (
            <div className="p-4 bg-muted/40 rounded-xl border border-primary/20 space-y-3">
              <div className="flex justify-between items-center border-b border-border pb-2">
                <h4 className="font-bold text-sm text-foreground">Record Salary Settlement Payout</h4>
                <button onClick={() => setIsSettlementOpen(false)} className="text-xs text-muted-foreground hover:text-foreground">Cancel</button>
              </div>

              <form onSubmit={handleCreateSettlement} className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block mb-1 font-medium">Settlement Type</label>
                  <select
                    value={settlementData.type}
                    onChange={(e) => setSettlementData({ ...settlementData, type: e.target.value as any })}
                    className="w-full p-2 rounded-lg border border-border bg-background"
                  >
                    <option value="Weekly Settlement">Weekly Settlement</option>
                    <option value="Daily Payout">Daily Payout</option>
                    <option value="Monthly Salary">Monthly Salary</option>
                    <option value="Salary Settlement">Salary Settlement</option>
                  </select>
                </div>

                <div>
                  <label className="block mb-1 font-medium">Salary Period</label>
                  <input
                    type="text"
                    required
                    value={settlementData.salaryPeriod}
                    onChange={(e) => setSettlementData({ ...settlementData, salaryPeriod: e.target.value })}
                    className="w-full p-2 rounded-lg border border-border bg-background"
                  />
                </div>

                <div>
                  <label className="block mb-1 font-medium">Total Salary (₹)</label>
                  <input
                    type="number"
                    required
                    value={settlementData.salaryAmount}
                    onChange={(e) => setSettlementData({ ...settlementData, salaryAmount: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 rounded-lg border border-border bg-background font-semibold"
                  />
                </div>

                <div>
                  <label className="block mb-1 font-medium">Advance Deducted (₹)</label>
                  <input
                    type="number"
                    value={settlementData.advanceDeducted}
                    onChange={(e) => setSettlementData({ ...settlementData, advanceDeducted: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 rounded-lg border border-border bg-background text-amber-600 font-semibold"
                  />
                </div>

                <div>
                  <label className="block mb-1 font-medium">Payment Amount Paid (₹)</label>
                  <input
                    type="number"
                    required
                    value={settlementData.paymentAmount}
                    onChange={(e) => setSettlementData({ ...settlementData, paymentAmount: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 rounded-lg border border-border bg-background text-emerald-600 font-bold"
                  />
                </div>

                <div>
                  <label className="block mb-1 font-medium">Payout Date</label>
                  <input
                    type="date"
                    required
                    value={settlementData.date}
                    onChange={(e) => setSettlementData({ ...settlementData, date: e.target.value })}
                    className="w-full p-2 rounded-lg border border-border bg-background"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block mb-1 font-medium">Notes</label>
                  <input
                    type="text"
                    value={settlementData.notes}
                    onChange={(e) => setSettlementData({ ...settlementData, notes: e.target.value })}
                    className="w-full p-2 rounded-lg border border-border bg-background"
                    placeholder="e.g. Settlement for week completed"
                  />
                </div>

                <div className="col-span-2 flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsSettlementOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-border font-medium hover:bg-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                  >
                    Save Settlement Record
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
