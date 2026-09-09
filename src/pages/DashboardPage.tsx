import { useMemo, useState } from 'react';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import {
  FolderKanban,
  Users,
  IndianRupee,
  TrendingUp,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Package,
  FileText,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { formatRupee } from '@/lib/utils';
import { 
  getProjects, 
  getWorkers, 
  getLowStockMaterials, 
  getClients,
  getMaterialTransactions,
  getReports
} from '@/lib/storage';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

export default function DashboardPage() {
  const { user } = useAuth();
  const projects = getProjects();
  const workers = getWorkers();
  const lowStockMaterials = getLowStockMaterials();
  const clients = getClients();
  const transactions = getMaterialTransactions();
  const reports = getReports();

  const userRole = user?.role || 'Client';

  // Filter projects by client for Client Role
  const clientVisibleProjects = useMemo(() => {
    if (userRole === 'Client') {
      const firstName = user?.name ? user.name.split(' ')[0].toLowerCase() : '';
      const matchedClient = clients.find(c => c.name.toLowerCase().includes('elite') || (firstName && c.name.toLowerCase().includes(firstName)));
      const clientId = matchedClient?.id || 'client-1';
      return projects.filter(p => p.clientId === clientId);
    }
    return projects;
  }, [projects, userRole, clients, user]);

  const stats = useMemo(() => {
    const totalBudget = clientVisibleProjects.reduce((sum, p) => sum + p.budget, 0);
    const totalSpent = clientVisibleProjects.reduce((sum, p) => sum + p.spent, 0);
    const activeProjects = clientVisibleProjects.filter(p => p.status === 'Active').length;
    const activeWorkers = workers.filter(w => w.status === 'Active').length;
    const budgetUtilization = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

    // Filter pending material amounts
    const pendingTxs = transactions.filter(t => t.status === 'Pending' && t.type === 'Credit');
    const totalPendingLedger = pendingTxs.reduce((sum, t) => sum + (t.amount || 0), 0);

    return {
      totalProjects: clientVisibleProjects.length,
      activeProjects,
      totalWorkers: workers.length,
      activeWorkers,
      totalBudget,
      totalSpent,
      budgetUtilization,
      totalPendingLedger
    };
  }, [clientVisibleProjects, workers, transactions]);

  const recentReports = useMemo(() => {
    return reports
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 4);
  }, [reports]);

  // Bar chart data - Project Progress
  const barChartData = {
    labels: clientVisibleProjects.slice(0, 5).map(p => p.name.length > 15 ? p.name.slice(0, 15) + '...' : p.name),
    datasets: [
      {
        label: 'Progress %',
        data: clientVisibleProjects.slice(0, 5).map(p => p.progress),
        backgroundColor: 'hsl(24, 95%, 53%)',
        borderRadius: 8,
        barThickness: 24,
      },
    ],
  };

  const barChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      title: { display: false },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: 100,
        ticks: {
          callback: (value: number | string) => `${value}%`,
          color: 'hsl(215, 16%, 47%)',
        },
        grid: { color: 'hsl(214, 32%, 91%)' },
      },
      x: {
        ticks: { color: 'hsl(215, 16%, 47%)' },
        grid: { display: false },
      },
    },
  };

  // Doughnut chart data - Budget
  const doughnutChartData = {
    labels: ['Spent', 'Remaining'],
    datasets: [
      {
        data: [stats.totalSpent, Math.max(0, stats.totalBudget - stats.totalSpent)],
        backgroundColor: ['hsl(24, 95%, 53%)', 'hsl(215, 20%, 94%)'],
        borderWidth: 0,
        cutout: '70%',
      },
    ],
  };

  const doughnutChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom' as const,
        labels: { color: 'hsl(215, 16%, 47%)' },
      },
    },
  };

  const formatCurrency = (value: number) => {
    return formatRupee(value);
  };

  return (
    <div className="space-y-6">
      {/* Low Stock Warning - HIdden for Client Role */}
      {userRole !== 'Client' && lowStockMaterials.length > 0 && (
        <div className="alert-warning flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 alert-warning-icon flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-sm">Low Stock Warning</p>
            <p className="text-xs mt-0.5">
              {lowStockMaterials.length} material(s) are running low: {' '}
              <span className="font-bold">{lowStockMaterials.map(m => m.name).join(', ')}</span>
            </p>
          </div>
        </div>
      )}

      {/* Stats Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatsCard
          title={userRole === 'Client' ? "My Projects" : "Total Projects"}
          value={stats.totalProjects}
          icon={FolderKanban}
          iconType="primary"
        />
        <StatsCard
          title="Active Projects"
          value={stats.activeProjects}
          icon={TrendingUp}
          iconType="success"
        />
        {userRole !== 'Client' ? (
          <>
            <StatsCard
              title="Total Workers"
              value={stats.totalWorkers}
              icon={Users}
              iconType="info"
            />
            <StatsCard
              title="Active Workers"
              value={stats.activeWorkers}
              icon={Users}
              iconType="success"
            />
          </>
        ) : (
          <>
            <StatsCard
              title="Project Managers"
              value={1}
              icon={Users}
              iconType="info"
            />
            <StatsCard
              title="Site Engineers"
              value={2}
              icon={Users}
              iconType="success"
            />
          </>
        )}
        {userRole !== 'Site Engineer' && (
          <>
            <StatsCard
              title="Total Budget"
              value={formatCurrency(stats.totalBudget)}
              icon={IndianRupee}
              iconType="primary"
            />
            <StatsCard
              title={userRole === 'Client' ? "Total Spent" : "Budget Spent"}
              value={formatCurrency(stats.totalSpent)}
              icon={IndianRupee}
              iconType={stats.totalSpent > stats.totalBudget ? "destructive" : "warning"}
            />
          </>
        )}
      </div>

      {/* Budget Utilization Progress */}
      {userRole !== 'Site Engineer' && (
        <div className="stats-card">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-medium text-foreground">Project Budget Utilization</h3>
            <span className="text-sm font-semibold text-primary">
              {stats.budgetUtilization.toFixed(1)}%
            </span>
          </div>
          <div className="progress-bar">
            <div
              className="progress-bar-fill"
              style={{ width: `${Math.min(stats.budgetUtilization, 100)}%` }}
            />
          </div>
          <div className="flex justify-between mt-2 text-xs text-muted-foreground">
            <span>Spent: {formatCurrency(stats.totalSpent)}</span>
            <span>Remaining: {formatCurrency(Math.max(0, stats.totalBudget - stats.totalSpent))}</span>
          </div>
        </div>
      )}

      {/* Charts */}
      {clientVisibleProjects.length > 0 && (
        <div className={userRole === 'Site Engineer' ? "grid grid-cols-1 gap-6" : "grid grid-cols-1 lg:grid-cols-2 gap-6"}>
          <div className="chart-container">
            <h3 className="font-medium text-foreground mb-4">Project Progress Breakdown</h3>
            <div className="h-64">
              <Bar data={barChartData} options={barChartOptions} />
            </div>
          </div>

          {userRole !== 'Site Engineer' && (
            <div className="chart-container">
              <h3 className="font-medium text-foreground mb-4">Budget Utilization Overview</h3>
              <div className="h-64 flex items-center justify-center">
                <div className="w-full max-w-[280px]">
                  <Doughnut data={doughnutChartData} options={doughnutChartOptions} />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Table & Site Updates Feed Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Projects Table */}
        <div className="lg:col-span-2 stats-card overflow-hidden">
          <h3 className="font-medium text-foreground mb-4">
            {userRole === 'Client' ? "My Project Details" : "Recent Projects Overview"}
          </h3>
          <div className="overflow-x-auto -mx-6">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="pl-6">Project Name</th>
                  <th>Type</th>
                  <th>Stage</th>
                  <th>Status</th>
                  <th className={userRole === 'Site Engineer' ? "pr-6" : ""}>Progress</th>
                  {userRole !== 'Site Engineer' && <th className="pr-6">Budget</th>}
                </tr>
              </thead>
              <tbody>
                {clientVisibleProjects.slice(0, 5).map((project) => (
                  <tr key={project.id}>
                    <td className="pl-6 font-semibold text-foreground">{project.name}</td>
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
                    <td className={userRole === 'Site Engineer' ? "pr-6" : ""}>
                      <div className="flex items-center gap-2">
                        <div className="progress-bar w-16">
                          <div
                            className="progress-bar-fill"
                            style={{ width: `${project.progress}%` }}
                          />
                        </div>
                        <span className="text-sm text-muted-foreground font-semibold">
                          {project.progress}%
                        </span>
                      </div>
                    </td>
                    {userRole !== 'Site Engineer' && (
                      <td className="pr-6 text-muted-foreground font-semibold">
                        {formatCurrency(project.budget)}
                      </td>
                    )}
                  </tr>
                ))}
                {clientVisibleProjects.length === 0 && (
                  <tr>
                    <td colSpan={userRole === 'Site Engineer' ? 5 : 6} className="text-center py-8 text-muted-foreground">
                      No projects found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Updates & Reports Feed */}
        <div className="stats-card space-y-4">
          <div className="border-b border-border pb-3 flex items-center justify-between">
            <div>
              <h3 className="font-medium text-foreground">Recent Updates & Site Logs</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Latest announcements from Admins and Site Engineers</p>
            </div>
          </div>

          <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1">
            {recentReports.map((report) => (
              <div key={report.id} className="p-3 rounded-xl border border-border bg-muted/10 space-y-2 hover:border-primary/20 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                    report.type === 'Progress' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
                    report.type === 'Safety' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                    'bg-amber-500/10 text-amber-500 border-amber-500/20'
                  }`}>
                    {report.type === 'Progress' ? 'Progress Update' : report.type === 'Safety' ? 'Safety Log' : 'Financial Report'}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">{report.date}</span>
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-foreground">{report.title}</h4>
                  <p className="text-[10px] text-muted-foreground font-semibold mt-0.5">
                    Project: {projects.find(p => p.id === report.projectId)?.name || 'Unknown'}
                  </p>
                </div>
                <p className="text-xs text-foreground leading-relaxed line-clamp-3 whitespace-pre-wrap">{report.content}</p>
                <div className="text-[10px] text-muted-foreground pt-1.5 border-t border-border/40">
                  By: <span className="font-medium text-foreground">{report.uploadedBy || 'System'}</span>
                </div>
              </div>
            ))}

            {recentReports.length === 0 && (
              <div className="text-center py-12 text-muted-foreground space-y-2">
                <FileText className="w-8 h-8 mx-auto text-muted-foreground/30" />
                <p className="text-xs font-semibold">No recent updates logged</p>
                <p className="text-[10px]">Updates will display here once they are published.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: React.ElementType;
  iconType: 'primary' | 'success' | 'warning' | 'info' | 'destructive';
}

function StatsCard({ title, value, icon: Icon, iconType }: StatsCardProps) {
  const colorMap = {
    primary: 'bg-primary/10 text-primary',
    success: 'bg-emerald-100 text-emerald-600',
    warning: 'bg-amber-100 text-amber-600',
    info: 'bg-blue-100 text-blue-600',
    destructive: 'bg-rose-100 text-rose-600'
  };

  return (
    <div className="stats-card">
      <div className="flex items-start justify-between">
        <div className={`stats-card-icon ${colorMap[iconType]}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="mt-4">
        <p className="text-2xl font-bold text-foreground">{value}</p>
        <p className="text-sm text-muted-foreground mt-1">{title}</p>
      </div>
    </div>
  );
}
