import { useState, useMemo } from 'react';
import { 
  FileText, 
  IndianRupee, 
  FolderKanban, 
  TrendingUp, 
  Briefcase,
  PlusCircle,
  Trash2,
  Calendar,
  AlertCircle,
  Filter,
  Plus,
  X,
  Building2,
  Package,
  Coffee,
  Truck,
  Wrench,
  UserCheck,
  Printer,
  ChevronRight,
  Download,
  PieChart as PieChartIcon
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { 
  getProjects, 
  getProjectExpenses, 
  getClients,
  getReports,
  setReports,
  Report,
  ProjectExpense,
  addProjectExpense,
  deleteProjectExpense,
  getWorkers,
  getWorkerTransactions,
  getMaterialTransactions
} from '@/lib/storage';
import { formatRupee } from '@/lib/utils';
import { generateProjectPdfReport } from '@/lib/pdfGenerator';

export default function ReportsPage() {
  const { user } = useAuth();
  const userRole = user?.role || 'Client';

  const [projects] = useState(getProjects());
  const [expenses, setExpensesState] = useState<ProjectExpense[]>(getProjectExpenses());
  const [clients] = useState(getClients());
  const [workers] = useState(getWorkers());
  const [workerTxs] = useState(getWorkerTransactions());
  const [materialTxs] = useState(getMaterialTransactions());
  const [reports, setReportsState] = useState<Report[]>(getReports());

  // Filter projects by client if role is Client
  const clientVisibleProjects = useMemo(() => {
    if (userRole === 'Client') {
      const firstName = user?.name ? user.name.split(' ')[0].toLowerCase() : '';
      const matchedClient = clients.find(c => c.name.toLowerCase().includes('elite') || (firstName && c.name.toLowerCase().includes(firstName)));
      const clientId = matchedClient?.id || 'client-1';
      return projects.filter(p => p.clientId === clientId);
    }
    return projects;
  }, [projects, userRole, clients, user]);

  // Selected Project Filter (Default to 'all' or first project)
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  
  // Date Range Presets: 'all', 'today', 'week', 'month', 'custom'
  const [dateRangePreset, setDateRangePreset] = useState<string>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  // Category & Item Filters
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedMaterialFilter, setSelectedMaterialFilter] = useState<string>('all');
  const [selectedWorkerFilter, setSelectedWorkerFilter] = useState<string>('all');

  // Modal to add a new project expense directly
  const [isAddExpenseModalOpen, setIsAddExpenseModalOpen] = useState(false);

  // Tab selection: 'expense-report' (default) or 'site-reports'
  const [activeTab, setActiveTab] = useState<'expense-report' | 'site-reports'>('expense-report');

  // Helper to refresh expenses
  const refreshExpenses = () => {
    setExpensesState(getProjectExpenses());
  };

  // Date filtering logic
  const filteredExpenses = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const now = new Date();
    
    // One week ago
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(now.getDate() - 7);
    const oneWeekAgoStr = oneWeekAgo.toISOString().split('T')[0];

    // Current month start
    const startOfMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

    return expenses.filter(exp => {
      // Project filter
      if (selectedProjectId !== 'all' && exp.projectId !== selectedProjectId) return false;

      // Date Range Preset Filter
      if (dateRangePreset === 'today' && exp.date !== todayStr) return false;
      if (dateRangePreset === 'week' && (exp.date < oneWeekAgoStr || exp.date > todayStr)) return false;
      if (dateRangePreset === 'month' && exp.date < startOfMonthStr) return false;
      if (dateRangePreset === 'custom') {
        if (customStartDate && exp.date < customStartDate) return false;
        if (customEndDate && exp.date > customEndDate) return false;
      }

      // Category filter
      if (selectedCategory !== 'all' && exp.category !== selectedCategory) return false;

      // Material filter
      if (selectedMaterialFilter !== 'all' && exp.materialName?.toLowerCase() !== selectedMaterialFilter.toLowerCase()) return false;

      // Worker filter
      if (selectedWorkerFilter !== 'all' && exp.workerName?.toLowerCase() !== selectedWorkerFilter.toLowerCase()) return false;

      return true;
    });
  }, [expenses, selectedProjectId, dateRangePreset, customStartDate, customEndDate, selectedCategory, selectedMaterialFilter, selectedWorkerFilter]);

  // Project Expense Breakdown calculations
  const reportData = useMemo(() => {
    // Determine target projects
    const targetProjects = selectedProjectId === 'all' 
      ? clientVisibleProjects 
      : clientVisibleProjects.filter(p => p.id === selectedProjectId);

    const totalBudget = targetProjects.reduce((sum, p) => sum + p.budget, 0);

    // Group expenses by Category
    let materialExpense = 0;
    let workerExpense = 0;
    let teaFoodExpense = 0;
    let transportationExpense = 0;
    let equipmentExpense = 0;
    let customOtherExpense = 0;

    const materialItemsMap: Record<string, {
      name: string;
      quantity: number;
      unit: string;
      rate: number;
      totalAmount: number;
      date: string;
      vendor: string;
      notes: string;
    }> = {};

    filteredExpenses.forEach(exp => {
      const amt = exp.amount || 0;
      if (exp.category === 'Material') {
        materialExpense += amt;
        const matKey = exp.subCategory || exp.materialName || exp.description;
        if (!materialItemsMap[matKey]) {
          materialItemsMap[matKey] = {
            name: exp.materialName || exp.subCategory || exp.description,
            quantity: exp.quantity || 1,
            unit: exp.unit || 'units',
            rate: exp.rate || (exp.quantity ? amt / exp.quantity : amt),
            totalAmount: amt,
            date: exp.date,
            vendor: exp.vendor || 'Supplier',
            notes: exp.notes || exp.description,
          };
        } else {
          materialItemsMap[matKey].quantity += (exp.quantity || 1);
          materialItemsMap[matKey].totalAmount += amt;
        }
      } else if (exp.category === 'Labor') {
        workerExpense += amt;
      } else if (exp.category === 'Tea/Food') {
        teaFoodExpense += amt;
      } else if (exp.category === 'Transportation') {
        transportationExpense += amt;
      } else if (exp.category === 'Equipment') {
        equipmentExpense += amt;
      } else {
        customOtherExpense += amt;
      }
    });

    const otherExpenses = teaFoodExpense + transportationExpense + equipmentExpense + customOtherExpense;
    const totalProjectExpense = materialExpense + workerExpense + otherExpenses;
    const remainingBudget = Math.max(0, totalBudget - totalProjectExpense);

    return {
      targetProjects,
      totalBudget,
      materialExpense,
      workerExpense,
      teaFoodExpense,
      transportationExpense,
      equipmentExpense,
      customOtherExpense,
      otherExpenses,
      totalProjectExpense,
      remainingBudget,
      materialItemsList: Object.values(materialItemsMap),
    };
  }, [clientVisibleProjects, selectedProjectId, filteredExpenses]);

  // Worker-wise expense summary
  const workerExpenseBreakdown = useMemo(() => {
    const workerMap: Record<string, {
      name: string;
      role: string;
      salaryType: string;
      salaryAmount: number;
      totalAdvances: number;
      totalPaid: number;
      pendingBalance: number;
    }> = {};

    workers.forEach(w => {
      // Check if worker belongs to target project
      if (selectedProjectId !== 'all' && w.siteId !== selectedProjectId) return;

      const workerExpenses = filteredExpenses.filter(e => e.workerId === w.id || e.workerName === w.name);
      const totalPaid = workerExpenses.reduce((sum, e) => sum + e.amount, 0);

      workerMap[w.id] = {
        name: w.name,
        role: w.role,
        salaryType: w.salaryType || 'Day',
        salaryAmount: w.salaryAmount || w.dailyWage || 0,
        totalAdvances: workerExpenses.filter(e => e.subCategory === 'Advance Payment').reduce((sum, e) => sum + e.amount, 0),
        totalPaid,
        pendingBalance: Math.max(0, (w.salaryAmount || 0) - totalPaid),
      };
    });

    return Object.values(workerMap);
  }, [workers, selectedProjectId, filteredExpenses]);

  const handleDeleteExpenseItem = (id: string) => {
    if (window.confirm('Are you sure you want to delete this expense record?')) {
      deleteProjectExpense(id);
      refreshExpenses();
    }
  };

  const handleDownloadPdf = () => {
    const targetProjects = selectedProjectId === 'all'
      ? clientVisibleProjects
      : clientVisibleProjects.filter(p => p.id === selectedProjectId);

    if (targetProjects.length === 0) {
      alert('No project selected to download.');
      return;
    }

    targetProjects.forEach(proj => {
      generateProjectPdfReport({
        project: proj,
        expenses: expenses,
        workers: workers,
        workerTransactions: workerTxs,
        dateFilterLabel: dateRangePreset === 'all' ? 'Entire Project Duration' : dateRangePreset === 'today' ? 'Today' : dateRangePreset === 'week' ? 'This Week' : dateRangePreset === 'month' ? 'This Month' : 'Custom Period',
      });
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & View Switch */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <FileText className="w-6 h-6 text-primary" />
            Detailed Project Expense Reports
          </h1>
          <p className="text-muted-foreground text-sm">
            Itemized material costs, worker salary disbursements, transport, food, equipment, and net project balance
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleDownloadPdf}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-md shadow-emerald-600/20"
            title="Download Detailed PDF Report"
          >
            <Download className="w-4 h-4" />
            Download PDF Report
          </button>

          <div className="flex bg-muted p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('expense-report')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'expense-report' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Project Expense Report
            </button>
            <button
              onClick={() => setActiveTab('site-reports')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'site-reports' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Site Logs & Progress Reports
            </button>
          </div>

          {userRole !== 'Site Engineer' && (
            <button
              onClick={() => setIsAddExpenseModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl hover:bg-primary/90 transition-all shadow-md shadow-primary/20"
            >
              <Plus className="w-4 h-4" />
              Add Expense
            </button>
          )}
        </div>
      </div>

      {activeTab === 'expense-report' ? (
        <>
          {/* Filters Bar (Project, Date Range, Category, Material, Worker) */}
          <div className="bg-card p-4 rounded-xl border border-border shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground uppercase tracking-wider">
              <Filter className="w-3.5 h-3.5 text-primary" />
              Report Filters & Timeframes
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {/* Project Filter */}
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Select Project</label>
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="all">All Projects</option>
                  {clientVisibleProjects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              {/* Date Range Filter */}
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Date Range</label>
                <select
                  value={dateRangePreset}
                  onChange={(e) => setDateRangePreset(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="all">Entire Project Duration</option>
                  <option value="today">Today</option>
                  <option value="week">This Week (Last 7 Days)</option>
                  <option value="month">This Month</option>
                  <option value="custom">Custom Date Range</option>
                </select>
              </div>

              {/* Category Filter */}
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Expense Category</label>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-xs font-medium focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  <option value="Material">Material Expense</option>
                  <option value="Labor">Worker / Labor Expense</option>
                  <option value="Tea/Food">Tea / Food Expenses</option>
                  <option value="Transportation">Transportation</option>
                  <option value="Equipment">Equipment</option>
                  <option value="Other">Other Custom Expenses</option>
                </select>
              </div>

              {/* Material Filter */}
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Filter Material</label>
                <select
                  value={selectedMaterialFilter}
                  onChange={(e) => setSelectedMaterialFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-xs font-medium focus:outline-none"
                >
                  <option value="all">All Materials</option>
                  <option value="Bricks">Bricks</option>
                  <option value="Cement">Cement</option>
                  <option value="Sand">Sand</option>
                  <option value="Steel">Steel Rods</option>
                  <option value="Gravel">Gravel / Aggregate</option>
                  <option value="Tiles">Tiles</option>
                  <option value="Paint">Paint</option>
                  <option value="Electrical Materials">Electrical Materials</option>
                  <option value="Plumbing Materials">Plumbing Materials</option>
                  <option value="Other Materials">Other Materials</option>
                </select>
              </div>

              {/* Worker Filter */}
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Filter Worker</label>
                <select
                  value={selectedWorkerFilter}
                  onChange={(e) => setSelectedWorkerFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-xs font-medium focus:outline-none"
                >
                  <option value="all">All Workers</option>
                  {workers.map(w => (
                    <option key={w.id} value={w.name}>{w.name} ({w.role})</option>
                  ))}
                </select>
              </div>
            </div>

            {dateRangePreset === 'custom' && (
              <div className="flex items-center gap-3 pt-2 border-t border-border">
                <div>
                  <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Start Date</label>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-border bg-background text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-muted-foreground mb-1">End Date</label>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-border bg-background text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Section 5 & 8: Project-wise Total Expense & Final Formula Summary */}
          <div className="bg-gradient-to-r from-primary/10 via-card to-emerald-500/10 p-6 rounded-2xl border border-primary/20 shadow-md space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-border/60 pb-3">
              <div>
                <span className="text-xs uppercase font-bold tracking-wider text-primary">Comprehensive Financial Overview</span>
                <h2 className="text-xl font-bold text-foreground mt-0.5">
                  {selectedProjectId === 'all' ? 'All Active Projects Summary' : reportData.targetProjects[0]?.name || 'Project Expense Report'}
                </h2>
              </div>
              <div className="flex items-center gap-3 mt-2 sm:mt-0">
                <button
                  onClick={handleDownloadPdf}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-lg hover:bg-emerald-700 transition-colors shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF Report
                </button>
                <div className="text-right">
                  <span className="text-xs text-muted-foreground block font-medium">Total Project Budget</span>
                  <span className="text-xl font-extrabold text-foreground">{formatRupee(reportData.totalBudget)}</span>
                </div>
              </div>
            </div>

            {/* Core Final Summary Formula Equation Banner */}
            <div className="bg-card p-4 rounded-xl border border-border shadow-sm text-center">
              <p className="text-xs uppercase font-bold text-muted-foreground tracking-wider mb-2">Final Expense Summary Formula</p>
              <div className="flex flex-wrap items-center justify-center gap-2 text-sm sm:text-base font-bold text-foreground">
                <span className="px-3 py-1.5 bg-blue-500/10 text-blue-600 rounded-lg border border-blue-500/20">
                  Material Expense: {formatRupee(reportData.materialExpense)}
                </span>
                <span className="text-muted-foreground font-bold">+</span>
                <span className="px-3 py-1.5 bg-purple-500/10 text-purple-600 rounded-lg border border-purple-500/20">
                  Worker Expense: {formatRupee(reportData.workerExpense)}
                </span>
                <span className="text-muted-foreground font-bold">+</span>
                <span className="px-3 py-1.5 bg-amber-500/10 text-amber-600 rounded-lg border border-amber-500/20">
                  Other Expenses: {formatRupee(reportData.otherExpenses)}
                </span>
                <span className="text-muted-foreground font-bold text-lg">=</span>
                <span className="px-4 py-1.5 bg-primary text-primary-foreground rounded-xl shadow-md font-extrabold text-base">
                  Total Project Expense: {formatRupee(reportData.totalProjectExpense)}
                </span>
              </div>
            </div>

            {/* Key Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="bg-card p-4 rounded-xl border border-border">
                <span className="text-xs text-muted-foreground font-medium block">Total Budget</span>
                <span className="text-lg font-bold text-foreground mt-1 block">{formatRupee(reportData.totalBudget)}</span>
              </div>

              <div className="bg-card p-4 rounded-xl border border-border">
                <span className="text-xs text-muted-foreground font-medium block">Total Amount Spent</span>
                <span className="text-lg font-bold text-primary mt-1 block">{formatRupee(reportData.totalProjectExpense)}</span>
              </div>

              <div className="bg-card p-4 rounded-xl border border-border">
                <span className="text-xs text-muted-foreground font-medium block">Remaining Budget</span>
                <span className="text-lg font-bold text-emerald-600 mt-1 block">{formatRupee(reportData.remainingBudget)}</span>
              </div>

              <div className="bg-card p-4 rounded-xl border border-border">
                <span className="text-xs text-muted-foreground font-medium block">Budget Utilized</span>
                <span className="text-lg font-bold text-foreground mt-1 block">
                  {reportData.totalBudget > 0 ? ((reportData.totalProjectExpense / reportData.totalBudget) * 100).toFixed(1) : 0}%
                </span>
              </div>
            </div>
          </div>

          {/* Section 6: Material-wise Expense Breakdown Table */}
          <div className="stats-card space-y-4">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Package className="w-5 h-5 text-blue-600" />
                  Material-wise Expense Breakdown
                </h3>
                <p className="text-xs text-muted-foreground">Itemized quantities, unit rates, and totals (Total Amount = Quantity × Rate)</p>
              </div>
              <span className="px-3 py-1 bg-blue-500/10 text-blue-600 font-bold rounded-lg text-xs">
                Total Material Cost: {formatRupee(reportData.materialExpense)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-muted/60 text-muted-foreground font-semibold border-b border-border">
                  <tr>
                    <th className="p-3">Item / Material Name</th>
                    <th className="p-3 text-right">Quantity</th>
                    <th className="p-3 text-center">Unit</th>
                    <th className="p-3 text-right">Rate (Unit Price)</th>
                    <th className="p-3 text-right">Total Amount (₹)</th>
                    <th className="p-3">Purchase Date</th>
                    <th className="p-3">Supplier / Vendor</th>
                    <th className="p-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-medium">
                  {filteredExpenses.filter(e => e.category === 'Material').map((mat) => {
                    const totalCalc = mat.amount || ((mat.quantity || 1) * (mat.rate || 0));
                    return (
                      <tr key={mat.id} className="hover:bg-muted/20">
                        <td className="p-3 font-semibold text-foreground flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                          {mat.materialName || mat.subCategory || mat.description}
                        </td>
                        <td className="p-3 text-right font-bold text-foreground">{mat.quantity || 1}</td>
                        <td className="p-3 text-center text-muted-foreground">{mat.unit || 'pcs'}</td>
                        <td className="p-3 text-right font-medium text-foreground">{formatRupee(mat.rate || (mat.amount / (mat.quantity || 1)))}</td>
                        <td className="p-3 text-right font-extrabold text-blue-600">{formatRupee(totalCalc)}</td>
                        <td className="p-3 text-muted-foreground whitespace-nowrap">{mat.date}</td>
                        <td className="p-3 text-muted-foreground">{mat.vendor || 'Supplier'}</td>
                        <td className="p-3 text-muted-foreground text-xs max-w-[160px] truncate" title={mat.notes || mat.description}>
                          {mat.notes || mat.description}
                        </td>
                      </tr>
                    );
                  })}

                  {filteredExpenses.filter(e => e.category === 'Material').length === 0 && (
                    <tr>
                      <td colSpan={8} className="text-center py-8 text-muted-foreground">
                        No material transactions found for the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 8: Worker Expense Breakdown Table */}
          <div className="stats-card space-y-4">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-purple-600" />
                  Worker & Labor Expense Breakdown
                </h3>
                <p className="text-xs text-muted-foreground">Worker salary rates, advances paid, settlements, and pending balances</p>
              </div>
              <span className="px-3 py-1 bg-purple-500/10 text-purple-600 font-bold rounded-lg text-xs">
                Total Worker Cost: {formatRupee(reportData.workerExpense)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-muted/60 text-muted-foreground font-semibold border-b border-border">
                  <tr>
                    <th className="p-3">Worker Name</th>
                    <th className="p-3">Role / Work Type</th>
                    <th className="p-3 text-center">Salary Type</th>
                    <th className="p-3 text-right">Salary Rate</th>
                    <th className="p-3 text-right">Advances Received</th>
                    <th className="p-3 text-right">Total Salary Paid</th>
                    <th className="p-3 text-right">Pending Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-medium">
                  {workerExpenseBreakdown.map((w, idx) => (
                    <tr key={idx} className="hover:bg-muted/20">
                      <td className="p-3 font-semibold text-foreground flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                        {w.name}
                      </td>
                      <td className="p-3 text-muted-foreground">{w.role}</td>
                      <td className="p-3 text-center">
                        <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-muted border border-border">
                          {w.salaryType}
                        </span>
                      </td>
                      <td className="p-3 text-right font-medium text-foreground">{formatRupee(w.salaryAmount)}</td>
                      <td className="p-3 text-right font-bold text-amber-600">{formatRupee(w.totalAdvances)}</td>
                      <td className="p-3 text-right font-bold text-emerald-600">{formatRupee(w.totalPaid)}</td>
                      <td className="p-3 text-right font-bold text-primary">{formatRupee(w.pendingBalance)}</td>
                    </tr>
                  ))}

                  {workerExpenseBreakdown.length === 0 && (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-muted-foreground">
                        No worker records found for the selected project.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 7: Other Expense Tracking (Tea/Food, Transportation, Equipment, Custom) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Tea / Food Expenses */}
            <div className="stats-card space-y-3">
              <div className="flex justify-between items-center border-b border-border pb-2">
                <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <Coffee className="w-4 h-4 text-amber-600" />
                  Tea & Food Expenses
                </h4>
                <span className="text-xs font-bold text-amber-600 bg-amber-500/10 px-2 py-0.5 rounded">
                  {formatRupee(reportData.teaFoodExpense)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-muted/40 text-muted-foreground font-semibold">
                    <tr>
                      <th className="p-2">Date</th>
                      <th className="p-2">Description</th>
                      <th className="p-2 text-right">Amount (₹)</th>
                      <th className="p-2">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredExpenses.filter(e => e.category === 'Tea/Food').map(e => (
                      <tr key={e.id}>
                        <td className="p-2 text-muted-foreground">{e.date}</td>
                        <td className="p-2 font-medium text-foreground">{e.description}</td>
                        <td className="p-2 text-right font-bold text-amber-600">{formatRupee(e.amount)}</td>
                        <td className="p-2 text-muted-foreground text-[11px]">{e.notes || '-'}</td>
                      </tr>
                    ))}
                    {filteredExpenses.filter(e => e.category === 'Tea/Food').length === 0 && (
                      <tr><td colSpan={4} className="p-4 text-center text-muted-foreground text-xs">No tea/food expenses logged</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Transportation */}
            <div className="stats-card space-y-3">
              <div className="flex justify-between items-center border-b border-border pb-2">
                <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <Truck className="w-4 h-4 text-blue-600" />
                  Transportation Expenses
                </h4>
                <span className="text-xs font-bold text-blue-600 bg-blue-500/10 px-2 py-0.5 rounded">
                  {formatRupee(reportData.transportationExpense)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-muted/40 text-muted-foreground font-semibold">
                    <tr>
                      <th className="p-2">Date</th>
                      <th className="p-2">Description / Vehicle</th>
                      <th className="p-2 text-right">Amount (₹)</th>
                      <th className="p-2">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredExpenses.filter(e => e.category === 'Transportation').map(e => (
                      <tr key={e.id}>
                        <td className="p-2 text-muted-foreground">{e.date}</td>
                        <td className="p-2 font-medium text-foreground">{e.description} {e.vehicleDetails ? `(${e.vehicleDetails})` : ''}</td>
                        <td className="p-2 text-right font-bold text-blue-600">{formatRupee(e.amount)}</td>
                        <td className="p-2 text-muted-foreground text-[11px]">{e.notes || '-'}</td>
                      </tr>
                    ))}
                    {filteredExpenses.filter(e => e.category === 'Transportation').length === 0 && (
                      <tr><td colSpan={4} className="p-4 text-center text-muted-foreground text-xs">No transportation expenses logged</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Equipment */}
            <div className="stats-card space-y-3">
              <div className="flex justify-between items-center border-b border-border pb-2">
                <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-emerald-600" />
                  Equipment Rental & Purchase
                </h4>
                <span className="text-xs font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded">
                  {formatRupee(reportData.equipmentExpense)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-muted/40 text-muted-foreground font-semibold">
                    <tr>
                      <th className="p-2">Date</th>
                      <th className="p-2">Equipment / Vendor</th>
                      <th className="p-2 text-right">Amount (₹)</th>
                      <th className="p-2">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredExpenses.filter(e => e.category === 'Equipment').map(e => (
                      <tr key={e.id}>
                        <td className="p-2 text-muted-foreground">{e.date}</td>
                        <td className="p-2 font-medium text-foreground">{e.description} {e.vendor ? `(${e.vendor})` : ''}</td>
                        <td className="p-2 text-right font-bold text-emerald-600">{formatRupee(e.amount)}</td>
                        <td className="p-2 text-muted-foreground text-[11px]">{e.notes || '-'}</td>
                      </tr>
                    ))}
                    {filteredExpenses.filter(e => e.category === 'Equipment').length === 0 && (
                      <tr><td colSpan={4} className="p-4 text-center text-muted-foreground text-xs">No equipment expenses logged</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Custom / Other Expenses */}
            <div className="stats-card space-y-3">
              <div className="flex justify-between items-center border-b border-border pb-2">
                <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-purple-600" />
                  Miscellaneous Custom Expenses
                </h4>
                <span className="text-xs font-bold text-purple-600 bg-purple-500/10 px-2 py-0.5 rounded">
                  {formatRupee(reportData.customOtherExpense)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-muted/40 text-muted-foreground font-semibold">
                    <tr>
                      <th className="p-2">Date</th>
                      <th className="p-2">Category & Description</th>
                      <th className="p-2 text-right">Amount (₹)</th>
                      <th className="p-2">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredExpenses.filter(e => e.category === 'Other').map(e => (
                      <tr key={e.id}>
                        <td className="p-2 text-muted-foreground">{e.date}</td>
                        <td className="p-2 font-medium text-foreground">{e.subCategory || 'Other'}: {e.description}</td>
                        <td className="p-2 text-right font-bold text-purple-600">{formatRupee(e.amount)}</td>
                        <td className="p-2 text-muted-foreground text-[11px]">{e.notes || '-'}</td>
                      </tr>
                    ))}
                    {filteredExpenses.filter(e => e.category === 'Other').length === 0 && (
                      <tr><td colSpan={4} className="p-4 text-center text-muted-foreground text-xs">No custom expenses logged</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      ) : (
        /* Site Logs & Progress Reports Tab */
        <div className="stats-card space-y-4">
          <div className="flex justify-between items-center border-b border-border pb-3">
            <div>
              <h3 className="text-base font-bold text-foreground">Site Progress & Safety Reports</h3>
              <p className="text-xs text-muted-foreground">Field logs uploaded by site engineers and project managers</p>
            </div>
          </div>

          <div className="space-y-3">
            {reports.map(rep => (
              <div key={rep.id} className="p-4 bg-muted/30 rounded-xl border border-border space-y-2">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-xs font-bold text-primary uppercase tracking-wider">{rep.type} Report</span>
                    <h4 className="text-base font-bold text-foreground">{rep.title}</h4>
                    <p className="text-xs text-muted-foreground">Date: {rep.date} • Uploaded by: {rep.uploadedBy || 'Site Engineer'}</p>
                  </div>
                </div>
                <p className="text-sm text-foreground/90">{rep.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Project Expense Modal */}
      {isAddExpenseModalOpen && (
        <AddExpenseModal
          projects={clientVisibleProjects}
          materials={materialTxs}
          workers={workers}
          onClose={() => setIsAddExpenseModalOpen(false)}
          onSuccess={() => {
            refreshExpenses();
            setIsAddExpenseModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

/* =========================================================================
   ADD PROJECT EXPENSE MODAL (Allows adding Tea/Food, Transport, Equipment, etc.)
   ========================================================================= */
interface AddExpenseModalProps {
  projects: { id: string; name: string }[];
  materials: any[];
  workers: any[];
  onClose: () => void;
  onSuccess: () => void;
}

function AddExpenseModal({ projects, materials, workers, onClose, onSuccess }: AddExpenseModalProps) {
  const [formData, setFormData] = useState({
    projectId: projects[0]?.id || '',
    category: 'Material' as ProjectExpense['category'],
    subCategory: 'Bricks',
    description: '',
    amount: 0,
    quantity: 1,
    unit: 'pcs',
    rate: 0,
    vendor: '',
    vehicleDetails: '',
    date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  const handleCategoryChange = (cat: ProjectExpense['category']) => {
    let sub = 'Bricks';
    if (cat === 'Labor') sub = 'Weekly Settlement';
    if (cat === 'Tea/Food') sub = 'Tea / Food Expenses';
    if (cat === 'Transportation') sub = 'Transportation Logistics';
    if (cat === 'Equipment') sub = 'Equipment Rental';
    if (cat === 'Other') sub = 'Custom Expense';

    setFormData({
      ...formData,
      category: cat,
      subCategory: sub,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.projectId || !formData.description) {
      alert('Please fill out project and description.');
      return;
    }

    const calculatedAmt = formData.amount > 0 ? formData.amount : (formData.quantity * formData.rate);

    const newExpense: ProjectExpense = {
      id: `exp-${Date.now()}`,
      projectId: formData.projectId,
      amount: calculatedAmt,
      date: formData.date,
      category: formData.category,
      subCategory: formData.subCategory,
      description: formData.description,
      quantity: formData.quantity,
      unit: formData.unit,
      rate: formData.rate,
      vendor: formData.vendor,
      vehicleDetails: formData.vehicleDetails,
      notes: formData.notes,
    };

    addProjectExpense(newExpense);
    onSuccess();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content max-w-lg" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <Plus className="w-5 h-5 text-primary" />
            Add Project Expense Transaction
          </h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">Select Project</label>
            <select
              value={formData.projectId}
              onChange={(e) => setFormData({ ...formData, projectId: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm font-medium"
            >
              {projects.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Expense Category</label>
              <select
                value={formData.category}
                onChange={(e) => handleCategoryChange(e.target.value as any)}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm font-medium"
              >
                <option value="Material">Material</option>
                <option value="Labor">Worker / Labor</option>
                <option value="Tea/Food">Tea / Food</option>
                <option value="Transportation">Transportation</option>
                <option value="Equipment">Equipment</option>
                <option value="Other">Other Custom</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5">Sub-Category / Item</label>
              <input
                type="text"
                value={formData.subCategory}
                onChange={(e) => setFormData({ ...formData, subCategory: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm"
                placeholder="e.g. Bricks, Tea, Tipper Truck"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Description</label>
            <input
              type="text"
              required
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm"
              placeholder="e.g. Purchased 50,000 Bricks from Surya mfg"
            />
          </div>

          {formData.category === 'Material' && (
            <div className="grid grid-cols-3 gap-3 p-3 bg-muted/30 rounded-xl border border-border">
              <div>
                <label className="block text-xs font-semibold mb-1">Quantity</label>
                <input
                  type="number"
                  min="1"
                  value={formData.quantity}
                  onChange={(e) => setFormData({ ...formData, quantity: parseFloat(e.target.value) || 1 })}
                  className="w-full p-2 rounded-lg border border-border bg-background text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Unit</label>
                <input
                  type="text"
                  value={formData.unit}
                  onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                  className="w-full p-2 rounded-lg border border-border bg-background text-xs"
                  placeholder="e.g. bags, CFT, tons"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Rate (₹ / unit)</label>
                <input
                  type="number"
                  min="0"
                  value={formData.rate}
                  onChange={(e) => setFormData({ ...formData, rate: parseFloat(e.target.value) || 0 })}
                  className="w-full p-2 rounded-lg border border-border bg-background text-xs"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Total Amount (₹)</label>
              <input
                type="number"
                min="1"
                required
                value={formData.amount || (formData.quantity * formData.rate) || ''}
                onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none font-bold text-primary text-base"
                placeholder="Total cost"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5">Expense Date</label>
              <input
                type="date"
                required
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Vendor / Supplier</label>
              <input
                type="text"
                value={formData.vendor}
                onChange={(e) => setFormData({ ...formData, vendor: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm"
                placeholder="e.g. Kaveri Sand Traders"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5">Vehicle Details (If Transport)</label>
              <input
                type="text"
                value={formData.vehicleDetails}
                onChange={(e) => setFormData({ ...formData, vehicleDetails: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm"
                placeholder="e.g. Tipper Truck MH-12-AB-1234"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Notes</label>
            <input
              type="text"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none text-sm"
              placeholder="Additional expense details"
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
              className="flex-1 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-colors shadow-md shadow-primary/20"
            >
              Save Expense Record
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
