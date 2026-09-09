import { useState, useMemo, useEffect } from 'react';
import { Plus, Pencil, Trash2, X, Search, MapPin, Calendar, IndianRupee, Layers, Users, Package, Eye, ArrowLeft, PlusCircle, Camera, Upload, Image as ImageIcon, FileText, CheckCircle2, Clock, Download, FileCode, FolderKanban, History } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { 
  Project, 
  getProjects, 
  addProject, 
  updateProject, 
  deleteProject, 
  getClients, 
  getWorkers, 
  updateWorker,
  getProjectExpenses,
  addProjectExpense,
  getMaterials,
  getMaterialTransactions,
  addMaterialTransaction,
  calculateWorkerSalaryBreakdown,
  getReports,
  getReportsRaw,
  setReports,
  Report,
  Milestone,
  ProjectDocument,
  getWorkerTransactions,
  Worker,
  WorkerTransaction,
  getWorkerFinancialOverview
} from '@/lib/storage';
import { generateProjectPdfReport } from '@/lib/pdfGenerator';
import { formatRupee } from '@/lib/utils';

const projectTypes = ['Residential', 'Commercial', 'Industrial', 'Custom'] as const;
const projectStatuses = ['Active', 'Pending', 'Completed', 'Delayed'] as const;
const expenseCategories = ['Labor', 'Material', 'Equipment', 'Other'] as const;

export default function ProjectsPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>(getProjects());
  const [clients] = useState(getClients());
  const [workers, setWorkers] = useState(getWorkers());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  
  // Details view state
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'milestones' | 'reports' | 'documents' | 'gallery' | 'expenses' | 'workers' | 'materials'>('overview');
  const [selectedWorkerDetails, setSelectedWorkerDetails] = useState<Worker | null>(null);

  // Milestone form state
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDate, setNewMilestoneDate] = useState(new Date().toISOString().split('T')[0]);

  // Report form state
  const [newReportTitle, setNewReportTitle] = useState('');
  const [newReportContent, setNewReportContent] = useState('');
  const [newReportType, setNewReportType] = useState<'Progress' | 'Safety'>('Progress');

  // Document form state
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocType, setNewDocType] = useState('PDF');

  // Expense form state
  const [expenseForm, setExpenseForm] = useState({
    amount: '',
    date: new Date().toISOString().split('T')[0],
    category: 'Material' as typeof expenseCategories[number],
    description: ''
  });

  // Material debit (usage) form state
  const [materialUsageForm, setMaterialUsageForm] = useState({
    materialId: '',
    quantity: '',
    date: new Date().toISOString().split('T')[0],
  });

  const userRole = user?.role || 'Client';

  // Filter projects by client if the user is a client
  const clientVisibleProjects = useMemo(() => {
    if (userRole === 'Client') {
      const firstName = user?.name ? user.name.split(' ')[0].toLowerCase() : '';
      const matchedClient = clients.find(c => c.name.toLowerCase().includes('elite') || (firstName && c.name.toLowerCase().includes(firstName)));
      const clientId = matchedClient?.id || 'client-1';
      return projects.filter(p => p.clientId === clientId);
    }
    return projects;
  }, [projects, userRole, clients, user]);

  const filteredProjects = clientVisibleProjects.filter(project => {
    const matchesSearch = project.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          project.location.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = !filterStatus || project.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const handleSave = (projectData: Omit<Project, 'id' | 'spent'>) => {
    if (editingProject) {
      updateProject(editingProject.id, projectData);
    } else {
      const newProject: Project = {
        ...projectData,
        spent: 0,
        id: `proj-${Date.now()}`,
        milestones: [],
        documents: [],
      };
      addProject(newProject);
    }
    setProjects(getProjects());
    setIsModalOpen(false);
    setEditingProject(null);
  };

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !newMilestoneTitle) return;

    const newMilestone: Milestone = {
      id: `m-${Date.now()}`,
      title: newMilestoneTitle,
      dueDate: newMilestoneDate,
      status: 'Pending'
    };

    const updatedMilestones = [...(selectedProject.milestones || []), newMilestone];
    updateProject(selectedProject.id, { milestones: updatedMilestones });
    setProjects(getProjects());
    setNewMilestoneTitle('');
    setNewMilestoneDate(new Date().toISOString().split('T')[0]);
    toast.success('Milestone added successfully.');
  };

  const handleToggleMilestone = (milestoneId: string) => {
    if (!selectedProject || !selectedProject.milestones) return;

    const updatedMilestones = selectedProject.milestones.map(m => {
      if (m.id === milestoneId) {
        return { ...m, status: m.status === 'Completed' ? 'Pending' as const : 'Completed' as const };
      }
      return m;
    });

    updateProject(selectedProject.id, { milestones: updatedMilestones });
    setProjects(getProjects());
    toast.success('Milestone status updated.');
  };

  const handleDeleteMilestone = (milestoneId: string) => {
    if (!selectedProject || !selectedProject.milestones) return;
    if (window.confirm('Are you sure you want to delete this milestone?')) {
      const updatedMilestones = selectedProject.milestones.filter(m => m.id !== milestoneId);
      updateProject(selectedProject.id, { milestones: updatedMilestones });
      setProjects(getProjects());
      toast.success('Milestone deleted.');
    }
  };

  const handleAddReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !newReportTitle || !newReportContent) return;

    const newReport: Report = {
      id: `rep-${Date.now()}`,
      projectId: selectedProjectId,
      title: newReportTitle,
      content: newReportContent,
      date: new Date().toISOString().split('T')[0],
      type: newReportType,
      uploadedBy: user?.name || 'Site Engineer',
    };

    const rawReports = getReportsRaw();
    rawReports.unshift(newReport);
    setReports(rawReports);
    setProjects(getProjects());
    setNewReportTitle('');
    setNewReportContent('');
    toast.success('Site update report published.');
  };

  const handleDeleteReport = (reportId: string) => {
    if (window.confirm('Are you sure you want to delete this report?')) {
      const rawReports = getReportsRaw().filter(r => r.id !== reportId);
      setReports(rawReports);
      setProjects(getProjects());
      toast.success('Site report deleted.');
    }
  };

  const handleAddDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !newDocTitle) return;

    const newDoc: ProjectDocument = {
      id: `doc-${Date.now()}`,
      title: newDocTitle,
      fileType: newDocType,
      uploadDate: new Date().toISOString().split('T')[0],
      fileSize: '2.5 MB'
    };

    const updatedDocs = [...(selectedProject.documents || []), newDoc];
    updateProject(selectedProject.id, { documents: updatedDocs });
    setProjects(getProjects());
    setNewDocTitle('');
    toast.success('Document uploaded successfully.');
  };

  const handleDeleteDoc = (docId: string) => {
    if (!selectedProject || !selectedProject.documents) return;
    if (window.confirm('Are you sure you want to delete this document?')) {
      const updatedDocs = selectedProject.documents.filter(d => d.id !== docId);
      updateProject(selectedProject.id, { documents: updatedDocs });
      setProjects(getProjects());
      toast.success('Document deleted.');
    }
  };

  const handleDownloadDoc = (docTitle: string) => {
    toast.info(`Downloading document "${docTitle}"...`);
  };

  const handleDownloadProjectPdf = (project: Project, e?: React.MouseEvent) => {
    e?.stopPropagation();
    generateProjectPdfReport({
      project,
      expenses: getProjectExpenses(),
      workers: getWorkers(),
      workerTransactions: getWorkerTransactions(),
      dateFilterLabel: 'Entire Project Duration',
    });
    toast.success(`PDF report generated for ${project.name}`);
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Are you sure you want to delete this project and all associated data?')) {
      deleteProject(id);
      setProjects(getProjects());
      if (selectedProjectId === id) setSelectedProjectId(null);
    }
  };

  const handleEdit = (project: Project, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingProject(project);
    setIsModalOpen(true);
  };

  const formatCurrency = (value: number) => {
    return formatRupee(value);
  };

  const getClientName = (clientId: string) => {
    return clients.find(c => c.id === clientId)?.name || 'Unknown Client';
  };

  const selectedProject = projects.find(p => p.id === selectedProjectId);

  const [projectProgress, setProjectProgress] = useState(0);

  useEffect(() => {
    if (selectedProject) {
      setProjectProgress(selectedProject.progress);
    }
  }, [selectedProjectId, selectedProject]);

  const handleUpdateProgress = () => {
    if (!selectedProjectId) return;
    updateProject(selectedProjectId, { progress: projectProgress });
    setProjects(getProjects());
    toast.success(`Project progress updated to ${projectProgress}%.`);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedProjectId) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const currentImages = selectedProject?.siteImages || [];
      const updatedImages = [...currentImages, base64String];
      
      updateProject(selectedProjectId, { siteImages: updatedImages });
      setProjects(getProjects());
      toast.success('Site progress photo uploaded.');
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteImage = (index: number) => {
    if (!selectedProjectId || !selectedProject) return;
    if (window.confirm('Are you sure you want to delete this site image?')) {
      const currentImages = selectedProject.siteImages || [];
      const updatedImages = currentImages.filter((_, idx) => idx !== index);
      
      updateProject(selectedProjectId, { siteImages: updatedImages });
      setProjects(getProjects());
      toast.success('Site progress photo deleted.');
    }
  };

  // Sub-data for the selected project
  const projectExpenses = useMemo(() => {
    if (!selectedProjectId) return [];
    return getProjectExpenses()
      .filter(e => e.projectId === selectedProjectId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [selectedProjectId, projects]);

  const projectMaterials = useMemo(() => {
    if (!selectedProjectId) return [];
    return getMaterials().filter(m => m.siteId === selectedProjectId);
  }, [selectedProjectId]);

  const materialTransactions = useMemo(() => {
    if (!selectedProjectId) return [];
    return getMaterialTransactions()
      .filter(t => t.projectId === selectedProjectId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [selectedProjectId]);

  const assignedWorkersList = useMemo(() => {
    if (!selectedProject) return [];
    return workers.filter(w => selectedProject.assignedWorkers.includes(w.id));
  }, [selectedProject, workers]);

  const projectReports = useMemo(() => {
    if (!selectedProjectId) return [];
    return getReports()
      .filter(r => r.projectId === selectedProjectId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [selectedProjectId, projects]);

  // Daily and monthly expenses
  const expenseMetrics = useMemo(() => {
    if (projectExpenses.length === 0) return { daily: 0, monthly: 0, total: 0 };
    const todayStr = new Date().toISOString().split('T')[0];
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    let daily = 0;
    let monthly = 0;
    let total = 0;

    projectExpenses.forEach(exp => {
      total += exp.amount;
      if (exp.date === todayStr) {
        daily += exp.amount;
      }
      const expDate = new Date(exp.date);
      if (expDate.getMonth() === currentMonth && expDate.getFullYear() === currentYear) {
        monthly += exp.amount;
      }
    });

    return { daily, monthly, total };
  }, [projectExpenses]);

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const amountVal = parseFloat(expenseForm.amount);
    if (isNaN(amountVal) || amountVal <= 0) return;

    addProjectExpense({
      id: `exp-${Date.now()}`,
      projectId: selectedProjectId,
      amount: amountVal,
      date: expenseForm.date,
      category: expenseForm.category,
      description: expenseForm.description
    });

    // Refresh states
    setProjects(getProjects());
    setExpenseForm({
      amount: '',
      date: new Date().toISOString().split('T')[0],
      category: 'Material',
      description: ''
    });
  };

  const handleAddMaterialUsage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const qtyVal = parseFloat(materialUsageForm.quantity);
    if (isNaN(qtyVal) || qtyVal <= 0 || !materialUsageForm.materialId) return;

    const selectedMat = getMaterials().find(m => m.id === materialUsageForm.materialId);
    if (!selectedMat) return;

    const dateObj = new Date(materialUsageForm.date);
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayName = dayNames[dateObj.getDay()];

    addMaterialTransaction({
      id: `tx-usage-${Date.now()}`,
      materialId: materialUsageForm.materialId,
      materialName: selectedMat.name,
      projectId: selectedProjectId,
      type: 'Debit', // debit represents material usage
      quantity: qtyVal,
      unit: selectedMat.unit,
      date: materialUsageForm.date,
      dayOfWeek: dayName,
      status: 'Paid',
    });

    // Add as project expense automatically
    // estimate cost per unit for transaction usage (e.g. ₹10 per bag, ₹500 per ton)
    let unitCost = 10;
    if (selectedMat.name.toLowerCase().includes('steel')) unitCost = 1000;
    if (selectedMat.name.toLowerCase().includes('sand')) unitCost = 5;
    if (selectedMat.name.toLowerCase().includes('brick')) unitCost = 150;
    const estimatedCost = qtyVal * unitCost;

    addProjectExpense({
      id: `exp-matusage-${Date.now()}`,
      projectId: selectedProjectId,
      amount: estimatedCost,
      date: materialUsageForm.date,
      category: 'Material',
      description: `Used ${qtyVal} ${selectedMat.unit} of ${selectedMat.name} on site`
    });

    // Refresh states
    setProjects(getProjects());
    setMaterialUsageForm({
      materialId: '',
      quantity: '',
      date: new Date().toISOString().split('T')[0],
    });
  };

  const toggleWorkerAssignment = (workerId: string) => {
    if (!selectedProject) return;
    let newAssigned: string[];
    if (selectedProject.assignedWorkers.includes(workerId)) {
      newAssigned = selectedProject.assignedWorkers.filter(id => id !== workerId);
    } else {
      newAssigned = [...selectedProject.assignedWorkers, workerId];
    }
    
    updateProject(selectedProject.id, { assignedWorkers: newAssigned });
    
    // Also update worker site reference
    updateWorker(workerId, { siteId: selectedProject.assignedWorkers.includes(workerId) ? '' : selectedProject.id });
    
    setProjects(getProjects());
    setWorkers(getWorkers());
  };

  return (
    <div className="space-y-6">
      {selectedProject ? (
        // ================= SELECTED PROJECT DETAIL PANEL =================
        <div className="space-y-6 animate-fadeIn">
          {/* Details Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-border pb-4">
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setSelectedProjectId(null)} 
                className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-2xl font-bold text-foreground">{selectedProject.name}</h1>
                <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {selectedProject.location}
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={(e) => handleDownloadProjectPdf(selectedProject, e)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition-colors shadow-sm shadow-emerald-600/20"
              >
                <Download className="w-4 h-4" />
                Download PDF Report
              </button>
              {userRole !== 'Client' && userRole !== 'Site Engineer' && (
                <button
                  onClick={(e) => handleEdit(selectedProject, e)}
                  className="flex items-center gap-2 px-4 py-2 border border-border rounded-xl text-sm font-medium hover:bg-muted transition-colors"
                >
                  <Pencil className="w-4 h-4" />
                  Edit Project
                </button>
              )}
              <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${
                selectedProject.status === 'Active' ? 'badge-active' :
                selectedProject.status === 'Completed' ? 'badge-completed' :
                selectedProject.status === 'Delayed' ? 'badge-delayed' : 'badge-pending'
              }`}>
                {selectedProject.status}
              </span>
            </div>
          </div>

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {userRole === 'Site Engineer' ? (
              <>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Project Progress</p>
                  <p className="text-2xl font-bold text-primary mt-1">{selectedProject.progress}%</p>
                  <div className="mt-2 text-xs text-muted-foreground">Overall completion status</div>
                </div>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Assigned Workers</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{assignedWorkersList.length}</p>
                  <div className="mt-2 text-xs text-muted-foreground">Active workforce on site</div>
                </div>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Material Types Tracked</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{projectMaterials.length}</p>
                  <div className="mt-2 text-xs text-muted-foreground">
                    Low stock warning: <span className="font-semibold text-amber-600">{projectMaterials.filter(m => m.currentStock <= m.minStock).length}</span>
                  </div>
                </div>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Completion Target</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{selectedProject.endDate}</p>
                  <div className="mt-2 text-xs text-muted-foreground">Scheduled project end date</div>
                </div>
              </>
            ) : userRole === 'Client' ? (
              <>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Project Budget</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{formatCurrency(selectedProject.budget)}</p>
                  <div className="mt-2 text-xs text-muted-foreground">Contracted budget amount</div>
                </div>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Project Progress</p>
                  <p className="text-2xl font-bold text-primary mt-1">{selectedProject.progress}%</p>
                  <div className="mt-2 text-xs text-muted-foreground">Current completion status</div>
                </div>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Project Start</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{selectedProject.startDate}</p>
                  <div className="mt-2 text-xs text-muted-foreground">Official kick-off date</div>
                </div>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Completion Target</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{selectedProject.endDate}</p>
                  <div className="mt-2 text-xs text-muted-foreground">Estimated completion date</div>
                </div>
              </>
            ) : (
              <>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Total Budget</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{formatCurrency(selectedProject.budget)}</p>
                  <div className="mt-2 text-xs text-muted-foreground">
                    Progress: <span className="font-semibold text-primary">{selectedProject.progress}%</span>
                  </div>
                </div>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Total Expense</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{formatCurrency(expenseMetrics.total)}</p>
                  <div className="mt-2 text-xs text-muted-foreground">
                    Utilization: <span className="font-semibold text-primary">{((expenseMetrics.total / selectedProject.budget) * 100).toFixed(1)}%</span>
                  </div>
                </div>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Monthly Expense</p>
                  <p className="text-2xl font-bold text-amber-600 mt-1">{formatCurrency(expenseMetrics.monthly)}</p>
                  <div className="mt-2 text-xs text-muted-foreground">This current calendar month</div>
                </div>
                <div className="stats-card">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Daily Expense</p>
                  <p className="text-2xl font-bold text-emerald-600 mt-1">{formatCurrency(expenseMetrics.daily)}</p>
                  <div className="mt-2 text-xs text-muted-foreground">Logged today</div>
                </div>
              </>
            )}
          </div>

          {/* Details Navigation Tabs */}
          <div className="flex border-b border-border overflow-x-auto">
            {(['overview', 'milestones', 'reports', 'documents', 'gallery', 'expenses', 'workers', 'materials'] as const).map((tab) => {
              // Hide tabs based on roles
              if (userRole === 'Client' && (tab === 'expenses' || tab === 'workers' || tab === 'materials')) return null;
              if (userRole === 'Site Engineer' && tab === 'expenses') return null;
              
              const icons = {
                overview: Layers,
                milestones: CheckCircle2,
                reports: FileText,
                documents: FolderKanban,
                gallery: Camera,
                expenses: IndianRupee,
                workers: Users,
                materials: Package
              };
              const IconComp = icons[tab];

              const labels = {
                overview: 'Overview',
                milestones: 'Milestones',
                reports: 'Site Updates',
                documents: 'Documents',
                gallery: 'Gallery',
                expenses: 'Expenses',
                workers: 'Workers',
                materials: 'Materials'
              };
              
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex items-center gap-2 px-5 py-3 border-b-2 font-medium text-sm transition-all whitespace-nowrap ${
                    activeTab === tab 
                      ? 'border-primary text-primary' 
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <IconComp className="w-4 h-4" />
                  <span>{labels[tab]}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Content Panels */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <div className="stats-card space-y-4">
                  <h3 className="font-semibold text-lg text-foreground border-b border-border pb-2">Project Information</h3>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground block">Client / Developer</span>
                      <span className="font-semibold text-foreground text-base">{getClientName(selectedProject.clientId)}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Construction Stage</span>
                      <span className={`inline-flex items-center mt-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                        selectedProject.stage === 'In Progress' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
                        selectedProject.stage === 'Completed' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                        selectedProject.stage === 'On Hold' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                        'bg-gray-500/10 text-muted-foreground border-gray-500/20'
                      }`}>
                        {selectedProject.stage || 'Planning'}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Project Type</span>
                      <span className="font-semibold text-foreground text-base">{selectedProject.type}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Site Location</span>
                      <span className="font-semibold text-foreground text-base">{selectedProject.location}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Total Built-Up Area</span>
                      <span className="font-semibold text-foreground text-base">{selectedProject.totalSqFt.toLocaleString()} Sq. Ft.</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Start Date</span>
                      <span className="font-semibold text-foreground text-base flex items-center gap-1.5 mt-0.5">
                        <Calendar className="w-4 h-4 text-muted-foreground" />
                        {selectedProject.startDate}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Expected Completion</span>
                      <span className="font-semibold text-foreground text-base flex items-center gap-1.5 mt-0.5">
                        <Calendar className="w-4 h-4 text-muted-foreground" />
                        {selectedProject.endDate}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="stats-card space-y-4">
                  <h3 className="font-semibold text-lg text-foreground">Overall Completion</h3>
                  {userRole === 'Site Engineer' || userRole === 'Admin' ? (
                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Adjust Progress Level:</span>
                        <span className="text-lg font-bold text-primary">{projectProgress}% Done</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={projectProgress}
                          onChange={(e) => setProjectProgress(parseInt(e.target.value))}
                          className="flex-1 accent-primary cursor-pointer h-2 bg-muted rounded-lg appearance-none"
                        />
                        <button
                          onClick={handleUpdateProgress}
                          className="px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-semibold shadow-sm transition-colors"
                        >
                          Update Progress
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-4">
                      <div className="progress-bar flex-1 h-3">
                        <div className="progress-bar-fill h-3" style={{ width: `${selectedProject.progress}%` }} />
                      </div>
                      <span className="text-lg font-bold text-primary">{selectedProject.progress}% Done</span>
                    </div>
                  )}
                  <p className="text-sm text-muted-foreground">
                    This project is currently marked as <span className="font-semibold">{selectedProject.status.toLowerCase()}</span>.
                    The current schedule targets completion on {selectedProject.endDate}.
                  </p>
                </div>
              </div>

              <div className="space-y-6">
                <div className="stats-card space-y-4">
                  <h3 className="font-semibold text-lg text-foreground">Quick Action Checklist</h3>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={selectedProject.progress > 0} readOnly className="rounded border-border text-primary focus:ring-primary" />
                      <span>Kick-off site excavation</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={selectedProject.progress >= 20} readOnly className="rounded border-border text-primary focus:ring-primary" />
                      <span>Pour foundation concrete</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={selectedProject.progress >= 50} readOnly className="rounded border-border text-primary focus:ring-primary" />
                      <span>Complete main structural framing</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={selectedProject.progress >= 80} readOnly className="rounded border-border text-primary focus:ring-primary" />
                      <span>Plumbing & electrical installation</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={selectedProject.progress === 100} readOnly className="rounded border-border text-primary focus:ring-primary" />
                      <span>Final safety & aesthetic sign-off</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'milestones' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Timeline Display */}
              <div className="lg:col-span-2 stats-card space-y-6">
                <h3 className="font-semibold text-lg text-foreground border-b border-border pb-2">Project Milestones Timeline</h3>
                
                <div className="relative border-l border-border pl-6 ml-4 space-y-6">
                  {selectedProject.milestones && selectedProject.milestones.length > 0 ? (
                    selectedProject.milestones.map((milestone) => {
                      const isCompleted = milestone.status === 'Completed';
                      return (
                        <div key={milestone.id} className="relative group">
                          {/* Timeline dot */}
                          <div className={`absolute -left-[31px] top-1.5 w-4 h-4 rounded-full border-2 ${
                            isCompleted ? 'bg-emerald-500 border-emerald-500' : 'bg-background border-border group-hover:border-primary'
                          } transition-all`} />
                          
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <h4 className={`font-semibold text-sm ${isCompleted ? 'text-muted-foreground line-through' : 'text-foreground'}`}>
                                {milestone.title}
                              </h4>
                              <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                Target Due Date: {milestone.dueDate}
                              </p>
                            </div>
                            
                            <div className="flex items-center gap-2">
                              {userRole !== 'Client' ? (
                                <>
                                  <label className="flex items-center gap-1.5 cursor-pointer text-xs select-none">
                                    <input
                                      type="checkbox"
                                      checked={isCompleted}
                                      onChange={() => handleToggleMilestone(milestone.id)}
                                      className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5"
                                    />
                                    <span className="text-muted-foreground font-medium">Completed</span>
                                  </label>
                                  <button
                                    onClick={() => handleDeleteMilestone(milestone.id)}
                                    className="p-1 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                                    title="Delete milestone"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold ${
                                  isCompleted ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'
                                }`}>
                                  {milestone.status}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-8 text-center text-muted-foreground">
                      No milestones registered for this project.
                    </div>
                  )}
                </div>
              </div>

              {/* Add Milestone Form */}
              {userRole !== 'Client' && (
                <div className="stats-card space-y-4 h-fit">
                  <h3 className="font-semibold text-lg text-foreground pb-2 border-b border-border">Create Milestone</h3>
                  <form onSubmit={handleAddMilestone} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Milestone Title</label>
                      <input
                        type="text"
                        required
                        value={newMilestoneTitle}
                        onChange={(e) => setNewMilestoneTitle(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                        placeholder="e.g. Interior framing walkthrough"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Target Completion Date</label>
                      <input
                        type="date"
                        required
                        value={newMilestoneDate}
                        onChange={(e) => setNewMilestoneDate(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
                    >
                      <PlusCircle className="w-4 h-4" />
                      Add Milestone
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Reports List */}
              <div className="lg:col-span-2 stats-card space-y-6">
                <h3 className="font-semibold text-lg text-foreground border-b border-border pb-2">Site Updates & Logs</h3>
                
                <div className="space-y-4">
                  {projectReports.map((report) => (
                    <div key={report.id} className="p-4 rounded-xl border border-border bg-muted/10 space-y-3 hover:border-primary/20 transition-all">
                      <div className="flex justify-between items-start">
                        <div>
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            report.type === 'Progress' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
                            report.type === 'Safety' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                            'bg-amber-500/10 text-amber-500 border-amber-500/20'
                          }`}>
                            {report.type === 'Progress' ? 'Progress Update' : report.type === 'Safety' ? 'Safety Log' : 'Financial Log'}
                          </span>
                          <h4 className="font-bold text-base text-foreground mt-2">{report.title}</h4>
                        </div>
                        {userRole !== 'Client' && (
                          <button
                            onClick={() => handleDeleteReport(report.id)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                            title="Delete update"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      
                      <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{report.content}</p>
                      
                      <div className="pt-3 border-t border-border/40 flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          Published on {report.date}
                        </span>
                        <span>By: <span className="font-semibold text-foreground">{report.uploadedBy || 'System'}</span></span>
                      </div>
                    </div>
                  ))}

                  {projectReports.length === 0 && (
                    <div className="py-12 text-center text-muted-foreground space-y-2">
                      <FileText className="w-10 h-10 mx-auto text-muted-foreground/30" />
                      <p className="font-semibold text-sm">No updates posted yet</p>
                      <p className="text-xs">Any progress updates or site audits will appear here.</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Publish Update Form */}
              {userRole !== 'Client' && (
                <div className="stats-card space-y-4 h-fit">
                  <h3 className="font-semibold text-lg text-foreground pb-2 border-b border-border">Publish Site Update</h3>
                  <form onSubmit={handleAddReport} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Update Title</label>
                      <input
                        type="text"
                        required
                        value={newReportTitle}
                        onChange={(e) => setNewReportTitle(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                        placeholder="e.g. Concrete columns poured for Zone B"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Log Type</label>
                      <select
                        value={newReportType}
                        onChange={(e) => setNewReportType(e.target.value as any)}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none"
                      >
                        <option value="Progress">Progress Update</option>
                        <option value="Safety">Safety Log</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Details</label>
                      <textarea
                        rows={4}
                        required
                        value={newReportContent}
                        onChange={(e) => setNewReportContent(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm"
                        placeholder="Detail the progress, materials delivered, issues encountered..."
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
                    >
                      <PlusCircle className="w-4 h-4" />
                      Publish Update
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {activeTab === 'documents' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Document List */}
              <div className="lg:col-span-2 stats-card space-y-6">
                <h3 className="font-semibold text-lg text-foreground border-b border-border pb-2">Blueprints & Project Documents</h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {selectedProject.documents && selectedProject.documents.length > 0 ? (
                    selectedProject.documents.map((doc) => (
                      <div key={doc.id} className="p-4 rounded-xl border border-border bg-muted/10 flex items-start gap-4 hover:border-primary/20 transition-all group">
                        <div className="w-10 h-10 rounded-lg bg-red-500/10 text-red-500 flex items-center justify-center flex-shrink-0">
                          <FileCode className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="font-semibold text-sm text-foreground truncate group-hover:text-primary transition-colors">{doc.title}</h4>
                          <p className="text-xs text-muted-foreground mt-0.5">{doc.fileType} • {doc.fileSize}</p>
                          <p className="text-xs text-muted-foreground/60 mt-1">Uploaded: {doc.uploadDate}</p>
                          
                          <button
                            onClick={() => handleDownloadDoc(doc.title)}
                            className="mt-3 flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary/80 transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download Document
                          </button>
                        </div>
                        {userRole !== 'Client' && (
                          <button
                            onClick={() => handleDeleteDoc(doc.id)}
                            className="p-1 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors opacity-0 group-hover:opacity-100"
                            title="Delete document"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="col-span-full py-12 text-center text-muted-foreground space-y-2">
                      <FolderKanban className="w-10 h-10 mx-auto text-muted-foreground/30" />
                      <p className="font-semibold text-sm">No documents uploaded</p>
                      <p className="text-xs font-medium">Important project documents, blueprints, and permits will be listed here.</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Upload Document Form */}
              {userRole !== 'Client' && (
                <div className="stats-card space-y-4 h-fit">
                  <h3 className="font-semibold text-lg text-foreground pb-2 border-b border-border">Upload Mock Document</h3>
                  <form onSubmit={handleAddDoc} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Document Title</label>
                      <input
                        type="text"
                        required
                        value={newDocTitle}
                        onChange={(e) => setNewDocTitle(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                        placeholder="e.g. Zoning Clearance V3"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">File Type</label>
                      <select
                        value={newDocType}
                        onChange={(e) => setNewDocType(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none"
                      >
                        <option value="PDF">PDF Document</option>
                        <option value="DXF">CAD DXF Schema</option>
                        <option value="DWG">AutoCAD DWG Drawing</option>
                        <option value="DOCX">Word DOCX File</option>
                        <option value="XLSX">Spreadsheet XLSX Log</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
                    >
                      <Upload className="w-4 h-4" />
                      Upload Document
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {activeTab === 'gallery' && (
              <div className="stats-card space-y-6">
                <div className="flex justify-between items-center border-b border-border pb-3">
                  <div>
                    <h3 className="font-semibold text-lg text-foreground">Project Site Gallery</h3>
                    <p className="text-xs text-muted-foreground">Visual history of construction progress and updates</p>
                  </div>
                  {(userRole === 'Admin' || userRole === 'Site Engineer') && (
                    <div>
                      <label className="flex items-center gap-2 px-4 py-2 border border-dashed border-primary/40 text-primary hover:bg-primary/5 rounded-xl cursor-pointer text-xs font-semibold transition-all">
                        <Upload className="w-4 h-4" />
                        <span>Upload Site Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleImageUpload}
                        />
                      </label>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {selectedProject.siteImages && selectedProject.siteImages.length > 0 ? (
                    selectedProject.siteImages.map((img, idx) => (
                      <div key={idx} className="relative group overflow-hidden rounded-xl border border-border bg-muted aspect-video shadow-sm">
                        <img
                          src={img}
                          alt={`Site upload ${idx + 1}`}
                          className="object-cover w-full h-full transition-transform duration-300 group-hover:scale-105"
                        />
                        {(userRole === 'Admin' || userRole === 'Site Engineer') && (
                          <button
                            onClick={() => handleDeleteImage(idx)}
                            className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 hover:bg-destructive transition-all"
                            title="Delete image"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="col-span-full py-12 text-center text-muted-foreground flex flex-col items-center gap-3">
                      <Camera className="w-12 h-12 text-muted-foreground/40" />
                      <div>
                        <p className="font-semibold">No Site Images Available</p>
                        <p className="text-xs">
                          {userRole === 'Client' 
                            ? 'Site photos will be visible here once the engineering team uploads them.' 
                            : 'Snap and upload physical progress photos to share updates with clients.'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

          {activeTab === 'expenses' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Expense logger */}
              <div className="lg:col-span-2 stats-card space-y-4">
                <h3 className="font-semibold text-lg text-foreground pb-2 border-b border-border">Expense Transaction Ledger</h3>
                
                <div className="overflow-x-auto -mx-6">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th className="pl-6">Date</th>
                        <th>Category</th>
                        <th>Description</th>
                        <th className="pr-6 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {projectExpenses.map((exp) => (
                        <tr key={exp.id}>
                          <td className="pl-6 text-sm text-muted-foreground whitespace-nowrap">{exp.date}</td>
                          <td>
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                              exp.category === 'Labor' ? 'bg-blue-100 text-blue-800' :
                              exp.category === 'Material' ? 'bg-amber-100 text-amber-850' :
                              exp.category === 'Equipment' ? 'bg-purple-100 text-purple-800' :
                              'bg-gray-150 text-gray-800'
                            }`}>
                              {exp.category}
                            </span>
                          </td>
                          <td className="text-sm text-foreground">{exp.description}</td>
                          <td className="pr-6 font-semibold text-right text-foreground">{formatCurrency(exp.amount)}</td>
                        </tr>
                      ))}
                      {projectExpenses.length === 0 && (
                        <tr>
                          <td colSpan={4} className="text-center py-8 text-muted-foreground">
                            No expenses recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Add Expense Form */}
              {userRole !== 'Client' && (
                <div className="stats-card space-y-4">
                  <h3 className="font-semibold text-lg text-foreground">Record Expense</h3>
                  <form onSubmit={handleAddExpense} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Amount (₹)</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={expenseForm.amount}
                        onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                        placeholder="e.g. 5000"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Category</label>
                      <select
                        value={expenseForm.category}
                        onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value as any })}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      >
                        {expenseCategories.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Date</label>
                      <input
                        type="date"
                        required
                        value={expenseForm.date}
                        onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Description</label>
                      <input
                        type="text"
                        required
                        value={expenseForm.description}
                        onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                        placeholder="e.g. cement bag supplier payment"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
                    >
                      <PlusCircle className="w-4 h-4" />
                      Add Expense
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {activeTab === 'workers' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Assigned workers list */}
              <div className="lg:col-span-2 stats-card space-y-4">
                <h3 className="font-semibold text-lg text-foreground pb-2 border-b border-border">Assigned Employees / Workers</h3>
                <div className="overflow-x-auto -mx-6">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th className="pl-6">Worker Name</th>
                        <th>Role / Type</th>
                        {userRole !== 'Site Engineer' && (
                          <>
                            <th>Salary (Daily)</th>
                            <th>Weekly Pay</th>
                          </>
                        )}
                        <th>Phone</th>
                        <th className="pr-6 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assignedWorkersList.map((worker) => {
                        const salary = calculateWorkerSalaryBreakdown(worker);
                        return (
                          <tr 
                            key={worker.id}
                            onClick={() => setSelectedWorkerDetails(worker)}
                            className="hover:bg-muted/50 cursor-pointer transition-colors group"
                          >
                            <td className="pl-6 font-medium text-foreground">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-foreground group-hover:text-primary transition-colors">{worker.name}</span>
                              </div>
                            </td>
                            <td className="text-muted-foreground">{worker.role}</td>
                            {userRole !== 'Site Engineer' && (
                              <>
                                <td className="text-muted-foreground">{formatCurrency(salary.daily)}</td>
                                <td className="font-semibold text-primary">{formatCurrency(salary.weekly)}</td>
                              </>
                            )}
                            <td className="text-muted-foreground">{worker.phone || 'N/A'}</td>
                            <td className="pr-6 text-right">
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedWorkerDetails(worker);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors inline-flex items-center gap-1 text-xs font-semibold"
                                title="Click to view worker details & payment history"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Details</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {assignedWorkersList.length === 0 && (
                        <tr>
                          <td colSpan={6} className="text-center py-8 text-muted-foreground">
                            No employees assigned to this project. Use the panel on the right to assign staff.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Workers Assignment Control */}
              {userRole !== 'Client' && (
                <div className="stats-card space-y-4">
                  <h3 className="font-semibold text-lg text-foreground">Assign Workers</h3>
                  <p className="text-xs text-muted-foreground mb-2">Check/uncheck workers to allocate them to this project site.</p>
                  
                  <div className="max-h-[300px] overflow-y-auto space-y-2 border border-border rounded-xl p-3 bg-muted/20">
                    {workers.map((worker) => {
                      const isAssigned = selectedProject.assignedWorkers.includes(worker.id);
                      return (
                        <div 
                          key={worker.id} 
                          onClick={() => toggleWorkerAssignment(worker.id)}
                          className={`flex items-center justify-between p-2 rounded-lg cursor-pointer border transition-colors ${
                            isAssigned 
                              ? 'bg-primary/5 border-primary text-primary-foreground' 
                              : 'bg-card border-border hover:bg-muted text-muted-foreground'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-sm text-foreground">{worker.name}</p>
                            <p className="text-xs text-muted-foreground">{worker.role} • {worker.status}</p>
                          </div>
                          <input 
                            type="checkbox" 
                            checked={isAssigned}
                            onChange={() => {}} // toggling is handled by div click
                            className="rounded border-border text-primary focus:ring-primary" 
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'materials' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Stock levels at project site */}
              <div className="lg:col-span-2 space-y-6">
                <div className="stats-card space-y-4">
                  <h3 className="font-semibold text-lg text-foreground pb-2 border-b border-border">Site Materials & Usage Report</h3>
                  <div className="overflow-x-auto -mx-6">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th className="pl-6">Material</th>
                          <th>Current Stock</th>
                          <th>Min Level</th>
                          <th className="pr-6">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {projectMaterials.map((mat) => {
                          const isLow = mat.currentStock <= mat.minStock;
                          return (
                            <tr key={mat.id}>
                              <td className="pl-6 font-semibold text-foreground">{mat.name}</td>
                              <td className={`font-semibold ${isLow ? 'text-amber-600' : 'text-foreground'}`}>
                                {mat.currentStock} {mat.unit}
                              </td>
                              <td className="text-muted-foreground">{mat.minStock} {mat.unit}</td>
                              <td className="pr-6">
                                <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${isLow ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                  {isLow ? 'Reorder Needed' : 'Adequate'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                        {projectMaterials.length === 0 && (
                          <tr>
                            <td colSpan={4} className="text-center py-8 text-muted-foreground">
                              No inventory assigned to this project. Credit materials to this project from the Materials Page.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Transaction history for materials */}
                <div className="stats-card space-y-4">
                  <h3 className="font-semibold text-lg text-foreground pb-2 border-b border-border">Recent Material Movements</h3>
                  <div className="overflow-x-auto -mx-6">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th className="pl-6">Date</th>
                          <th>Type</th>
                          <th>Material</th>
                          <th>Quantity</th>
                          <th>Details</th>
                          <th className="pr-6">Payment</th>
                        </tr>
                      </thead>
                      <tbody>
                        {materialTransactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="pl-6 text-sm text-muted-foreground">{tx.date} ({tx.dayOfWeek})</td>
                            <td>
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                                tx.type === 'Credit' ? 'bg-emerald-100 text-emerald-800' : 'bg-orange-105 bg-orange-100 text-orange-850'
                              }`}>
                                {tx.type === 'Credit' ? 'Credit (In)' : 'Debit (Out)'}
                              </span>
                            </td>
                            <td className="font-semibold text-foreground">{tx.materialName}</td>
                            <td>{tx.quantity} {tx.unit}</td>
                            <td className="text-sm text-muted-foreground">
                              {tx.type === 'Credit' ? `Supplier: ${tx.supplierName || 'N/A'}` : 'Site Consumption'}
                            </td>
                            <td className="pr-6">
                              {tx.type === 'Credit' ? (
                                <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                                  tx.status === 'Paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-700'
                                }`}>
                                  {tx.status}
                                </span>
                              ) : '-'}
                            </td>
                          </tr>
                        ))}
                        {materialTransactions.length === 0 && (
                          <tr>
                            <td colSpan={6} className="text-center py-8 text-muted-foreground">
                              No movements recorded.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Log Usage (Debit) Form */}
              {userRole !== 'Client' && (
                <div className="stats-card space-y-4 h-fit">
                  <h3 className="font-semibold text-lg text-foreground">Log Material Consumption</h3>
                  <p className="text-xs text-muted-foreground">Log materials consumed at this project site (This will debit/reduce stock levels).</p>
                  
                  <form onSubmit={handleAddMaterialUsage} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Select Material</label>
                      <select
                        required
                        value={materialUsageForm.materialId}
                        onChange={(e) => setMaterialUsageForm({ ...materialUsageForm, materialId: e.target.value })}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      >
                        <option value="">Select a material...</option>
                        {projectMaterials.map(m => (
                          <option key={m.id} value={m.id}>{m.name} (Stock: {m.currentStock} {m.unit})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Quantity Consumed</label>
                      <input
                        type="number"
                        min="0.1"
                        step="any"
                        required
                        value={materialUsageForm.quantity}
                        onChange={(e) => setMaterialUsageForm({ ...materialUsageForm, quantity: e.target.value })}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                        placeholder="e.g. 15"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Date</label>
                      <input
                        type="date"
                        required
                        value={materialUsageForm.date}
                        onChange={(e) => setMaterialUsageForm({ ...materialUsageForm, date: e.target.value })}
                        className="w-full px-4 py-2 rounded-xl border border-border bg-background focus:outline-none"
                      />
                    </div>
                    
                    <button
                      type="submit"
                      disabled={!materialUsageForm.materialId}
                      className="w-full py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <PlusCircle className="w-4 h-4" />
                      Log Usage
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        // ================= OVERALL PROJECTS LIST VIEW =================
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
            <div>
              <h1 className="text-2xl font-bold text-foreground">Projects</h1>
              <p className="text-muted-foreground">Track and manage construction sites and project operations</p>
            </div>
            {userRole !== 'Client' && userRole !== 'Site Engineer' && (
              <button
                onClick={() => {
                  setEditingProject(null);
                  setIsModalOpen(true);
                }}
                className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Project
              </button>
            )}
          </div>

          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search projects by name or location..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-4 py-2.5 rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-muted-foreground"
            >
              <option value="">All Statuses</option>
              {projectStatuses.map(status => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </div>

          {/* Projects Table */}
          <div className="stats-card overflow-hidden">
            <div className="overflow-x-auto -mx-6">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="pl-6">Project Name</th>
                    <th>Client</th>
                    <th>Type</th>
                    <th>Stage</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th>Location</th>
                    {userRole !== 'Site Engineer' && <th>Budget</th>}
                    <th className="pr-6">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProjects.map((project) => (
                    <tr 
                      key={project.id} 
                      onClick={() => setSelectedProjectId(project.id)}
                      className="cursor-pointer"
                    >
                      <td className="pl-6 font-semibold text-foreground hover:text-primary transition-colors">
                        {project.name}
                      </td>
                      <td className="text-muted-foreground">{getClientName(project.clientId)}</td>
                      <td className="text-muted-foreground">{project.type}</td>
                      <td>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${
                          project.stage === 'In Progress' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
                          project.stage === 'Completed' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                          project.stage === 'On Hold' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                          'bg-gray-500/10 text-muted-foreground border-gray-500/20'
                        }`}>
                          {project.stage || 'Planning'}
                        </span>
                      </td>
                      <td>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          project.status === 'Active' ? 'badge-active' :
                          project.status === 'Completed' ? 'badge-completed' :
                          project.status === 'Delayed' ? 'badge-delayed' : 'badge-pending'
                        }`}>
                          {project.status}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="progress-bar w-16">
                            <div className="progress-bar-fill" style={{ width: `${project.progress}%` }} />
                          </div>
                          <span className="text-sm font-medium text-muted-foreground">{project.progress}%</span>
                        </div>
                      </td>
                      <td className="text-sm text-muted-foreground max-w-[150px] truncate">{project.location}</td>
                      {userRole !== 'Site Engineer' && (
                        <td className="text-muted-foreground font-medium">{formatCurrency(project.budget)}</td>
                      )}
                      <td className="pr-6" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={(e) => handleDownloadProjectPdf(project, e)}
                            title="Download Detailed Project PDF Report"
                            className="p-1.5 rounded-lg hover:bg-emerald-500/10 text-emerald-600 transition-colors"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setSelectedProjectId(project.id)}
                            title="View Project Details"
                            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {userRole !== 'Client' && userRole !== 'Site Engineer' && (
                            <>
                              <button
                                onClick={(e) => handleEdit(project, e)}
                                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(project.id)}
                                className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredProjects.length === 0 && (
                    <tr>
                      <td colSpan={userRole === 'Site Engineer' ? 8 : 9} className="text-center py-8 text-muted-foreground">
                        No projects found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal */}
      {isModalOpen && (
        <ProjectModal
          project={editingProject}
          clients={clients}
          onSave={handleSave}
          onClose={() => {
            setIsModalOpen(false);
            setEditingProject(null);
          }}
        />
      )}

      {selectedWorkerDetails && selectedProject && (
        <WorkerProjectDetailsModal
          worker={selectedWorkerDetails}
          project={selectedProject}
          onClose={() => setSelectedWorkerDetails(null)}
        />
      )}
    </div>
  );
}

interface ProjectModalProps {
  project: Project | null;
  clients: { id: string; name: string }[];
  onSave: (data: Omit<Project, 'id' | 'spent'>) => void;
  onClose: () => void;
}

function ProjectModal({ project, clients, onSave, onClose }: ProjectModalProps) {
  const [formData, setFormData] = useState({
    name: project?.name || '',
    type: project?.type || 'Residential' as Project['type'],
    status: project?.status || 'Pending' as Project['status'],
    stage: project?.stage || 'Planning' as Project['stage'],
    progress: project?.progress || 0,
    startDate: project?.startDate || new Date().toISOString().split('T')[0],
    endDate: project?.endDate || '',
    budget: project?.budget || 0,
    location: project?.location || '',
    totalSqFt: project?.totalSqFt || 0,
    clientId: project?.clientId || clients[0]?.id || '',
    siteId: project?.siteId || `site-${Date.now()}`,
    managerId: project?.managerId || 'user-pm',
    assignedWorkers: project?.assignedWorkers || [] as string[],
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-lg font-semibold">
            {project ? 'Edit Project Details' : 'Add New Project'}
          </h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">Project Name</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              placeholder="e.g. Sunset Luxury Villas"
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Type</label>
              <select
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value as any })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {projectTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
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
                {projectStatuses.map(status => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Stage</label>
              <select
                value={formData.stage || 'Planning'}
                onChange={(e) => setFormData({ ...formData, stage: e.target.value as any })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="Planning">Planning</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="On Hold">On Hold</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Total Sq Feet</label>
              <input
                type="number"
                min="1"
                required
                value={formData.totalSqFt || ''}
                onChange={(e) => setFormData({ ...formData, totalSqFt: parseInt(e.target.value) || 0 })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                placeholder="e.g. 5000"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Client Developer</label>
              <select
                value={formData.clientId}
                onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {clients.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Location / Address</label>
            <input
              type="text"
              required
              value={formData.location}
              onChange={(e) => setFormData({ ...formData, location: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              placeholder="e.g. 456 River Rd, Suburbs"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Start Date</label>
              <input
                type="date"
                required
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Expected End Date</label>
              <input
                type="date"
                required
                value={formData.endDate}
                onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Budget (₹)</label>
              <input
                type="number"
                min="1"
                required
                value={formData.budget || ''}
                onChange={(e) => setFormData({ ...formData, budget: parseFloat(e.target.value) || 0 })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                placeholder="Total budget"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Progress %</label>
              <input
                type="number"
                min="0"
                max="100"
                value={formData.progress}
                onChange={(e) => setFormData({ ...formData, progress: parseInt(e.target.value) || 0 })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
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
              className="flex-1 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors"
            >
              {project ? 'Update Details' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface WorkerProjectDetailsModalProps {
  worker: Worker;
  project: Project;
  onClose: () => void;
}

function WorkerProjectDetailsModal({ worker, project, onClose }: WorkerProjectDetailsModalProps) {
  const [filterType, setFilterType] = useState<string>('');

  const overview = useMemo(() => {
    return getWorkerFinancialOverview(worker.id, project.id);
  }, [worker.id, project.id]);

  const filteredTransactions = useMemo(() => {
    return overview.transactions.filter((tx) => {
      if (filterType && tx.type !== filterType) return false;
      return true;
    });
  }, [overview.transactions, filterType]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content max-w-4xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border bg-card sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-lg border border-primary/20">
              {worker.name.charAt(0)}
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                {worker.name}
                <span className={`px-2.5 py-0.5 text-xs rounded-full font-semibold border ${
                  worker.status === 'Active' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' : 'bg-muted text-muted-foreground border-border'
                }`}>
                  {worker.status}
                </span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {worker.role} • Phone: {worker.phone || 'N/A'} • Site: <span className="font-semibold text-foreground">{project.name}</span>
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Summary Financial Metric Cards for this specific Project/Site */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-amber-500/10 p-4 rounded-xl border border-amber-500/20">
              <span className="text-xs text-amber-800 dark:text-amber-300 font-semibold block">Total Advance Received</span>
              <span className="text-lg font-extrabold text-amber-600 block mt-1">
                {formatRupee(overview.totalAdvanceReceived)}
              </span>
              <span className="text-[11px] text-amber-700/80 mt-1 block">For {project.name}</span>
            </div>

            <div className="bg-emerald-500/10 p-4 rounded-xl border border-emerald-500/20">
              <span className="text-xs text-emerald-800 dark:text-emerald-300 font-semibold block">Total Payment Made</span>
              <span className="text-lg font-extrabold text-emerald-600 block mt-1">
                {formatRupee(overview.totalSalaryPaid)}
              </span>
              <span className="text-[11px] text-emerald-700/80 mt-1 block">Salary & Payouts</span>
            </div>

            <div className="bg-primary/10 p-4 rounded-xl border border-primary/20">
              <span className="text-xs text-primary font-semibold block">Remaining Balance</span>
              <span className="text-lg font-extrabold text-primary block mt-1">
                {formatRupee(overview.currentBalance)}
              </span>
              <span className="text-[11px] text-muted-foreground mt-1 block">Unpaid Balance</span>
            </div>

            <div className="bg-muted/40 p-4 rounded-xl border border-border">
              <span className="text-xs text-muted-foreground font-semibold block">Salary Rate</span>
              <span className="text-lg font-bold text-foreground block mt-1">
                {formatRupee(worker.salaryAmount || worker.dailyWage || 0)}
              </span>
              <span className="text-[11px] text-muted-foreground mt-1 block">Per {worker.salaryType || 'Day'}</span>
            </div>
          </div>

          {/* Payment & Transaction History Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-border pb-3">
            <div>
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <History className="w-4 h-4 text-primary" />
                Complete Payment History ({project.name})
              </h3>
              <p className="text-xs text-muted-foreground">Detailed records of advance payouts, salary settlements, and payment dates</p>
            </div>

            {/* Transaction Type Filter */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground font-medium">Filter:</span>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-border bg-background text-xs font-medium focus:outline-none"
              >
                <option value="">All Transactions</option>
                <option value="Advance Payment">Advance Payment</option>
                <option value="Weekly Settlement">Weekly Settlement</option>
                <option value="Daily Payout">Daily Payout</option>
                <option value="Monthly Salary">Monthly Salary</option>
                <option value="Salary Settlement">Salary Settlement</option>
              </select>
            </div>
          </div>

          {/* Transaction History Ledger Table */}
          <div className="overflow-x-auto border border-border rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-muted/70 text-muted-foreground font-semibold border-b border-border">
                <tr>
                  <th className="p-3">Payment Date</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Salary Period</th>
                  <th className="p-3 text-right">Salary Amt</th>
                  <th className="p-3 text-right">Advance Received</th>
                  <th className="p-3 text-right">Payment Made</th>
                  <th className="p-3 text-right">Remaining Balance</th>
                  <th className="p-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-muted/30 transition-colors">
                    <td className="p-3 text-foreground font-semibold whitespace-nowrap">{tx.date}</td>
                    <td className="p-3">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        tx.type === 'Advance Payment' 
                          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20' 
                          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                      }`}>
                        {tx.type}
                      </span>
                    </td>
                    <td className="p-3 text-foreground">{tx.salaryPeriod || '-'}</td>
                    <td className="p-3 text-right font-semibold text-foreground">{formatRupee(tx.salaryAmount || 0)}</td>
                    <td className="p-3 text-right font-bold text-amber-600">{formatRupee(tx.advanceAmount || 0)}</td>
                    <td className="p-3 text-right font-bold text-emerald-600">{formatRupee(tx.paymentAmount || 0)}</td>
                    <td className="p-3 text-right font-bold text-primary">{formatRupee(tx.remainingBalance || 0)}</td>
                    <td className="p-3 text-muted-foreground text-xs max-w-[180px] truncate" title={tx.notes}>
                      {tx.notes || '-'}
                    </td>
                  </tr>
                ))}

                {filteredTransactions.length === 0 && (
                  <tr>
                    <td colSpan={8} className="text-center py-10 text-muted-foreground">
                      No payment or advance transaction history found for {worker.name} on this project site.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end p-4 border-t border-border bg-muted/20">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-secondary text-secondary-foreground rounded-xl font-semibold text-xs hover:bg-secondary/80 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
