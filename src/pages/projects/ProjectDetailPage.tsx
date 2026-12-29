import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { can } from '@/lib/access';
import { findProjectNavItem, projectNavFor } from '@/lib/project-workspace';
import type { Project, ProjectModuleKey } from '@/lib/types';
import { Button, ErrorNote, Spinner, StatusBadge } from '@/components/erp/ui';
import { ProjectForm } from './ProjectForm';
import { confirmThen } from '@/components/erp/dialogs';
import { OverviewModule } from './workspace/OverviewModule';
import { BoqScopeModule, MilestonesModule, TasksModule } from './workspace/PlanningModules';
import { DocumentsModule, GalleryModule, SiteUpdatesModule } from './workspace/FieldModules';
import { EquipmentModule, MaterialsModule, WorkersModule } from './workspace/ResourceModules';
import { QaQcModule, SafetyModule } from './workspace/GovernanceModules';
import { ExpensesModule } from './workspace/ExpensesModule';

export default function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const canEdit = can(user, 'projects', 'EDIT');
  const canDelete = can(user, 'projects', 'DELETE');

  const { data: p, isLoading, error } = useApiQuery<Project>(`/projects/${id}`);
  const [editing, setEditing] = useState(false);
  const act = useAction(['/projects']);

  if (isLoading) return <Spinner />;
  if (error || !p) return <ErrorNote error={error ?? new Error('Project not found')} />;

  const groups = projectNavFor(user);
  const activeItem = findProjectNavItem(user, searchParams.get('module'));
  const activeKey = activeItem.key;

  const selectModule = (key: ProjectModuleKey) => {
    setSearchParams(key === 'overview' ? {} : { module: key });
  };

  return (
    <div className="space-y-6">
      {/* Project Header */}
      <div className="flex flex-col lg:flex-row gap-4 justify-between items-start">
        <div>
          <Link to="/projects" className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1 mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> All projects
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-foreground">{p.name}</h1>
            <StatusBadge status={p.status} />
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            <span className="font-mono">{p.code}</span> · {p.client?.name ?? 'No client'} {p.site_name && `· ${p.site_name}`}
          </p>
        </div>
        {(canEdit || canDelete) && (
          <div className="flex gap-2">
            {canEdit && (
              <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {canDelete && (
              <Button
                variant="outline"
                icon={Trash2}
                onClick={() =>
                  confirmThen('Delete this project? Only projects without tasks, requests or extra works can be deleted.', () =>
                    act.mutate({ method: 'del', path: `/projects/${p.id}`, success: 'Project deleted' }, { onSuccess: () => navigate('/projects') }),
                  )
                }
              >
                Delete
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Mobile / Tablet Module Selector */}
      <div className="lg:hidden bg-card border border-border rounded-xl p-2 overflow-x-auto">
        <div className="flex gap-1.5 min-w-max">
          {groups.flatMap((g) =>
            g.items.map((item) => {
              const Icon = item.icon;
              const on = item.key === activeKey;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectModule(item.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    on ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            }),
          )}
        </div>
      </div>

      {/* Desktop Split Workspace: Grouped Module Nav + Active Module Content */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <aside className="hidden lg:block w-60 shrink-0 bg-card border border-border/80 rounded-xl p-3 space-y-4 sticky top-4" style={{ boxShadow: 'var(--shadow-card)' }}>
          {groups.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-2.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{group.title}</p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const on = item.key === activeKey;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => selectModule(item.key)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium text-left transition-colors ${
                      on
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${on ? 'text-primary' : ''}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        <main className="flex-1 min-w-0 w-full space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground">{activeItem.label}</h2>
              <p className="text-xs text-muted-foreground">{activeItem.description}</p>
            </div>
          </div>

          {activeKey === 'overview' && <OverviewModule project={p} onNavigateModule={selectModule} />}
          {activeKey === 'boq' && <BoqScopeModule project={p} />}
          {activeKey === 'milestones' && <MilestonesModule project={p} />}
          {activeKey === 'tasks' && <TasksModule project={p} />}
          {activeKey === 'site-updates' && <SiteUpdatesModule project={p} />}
          {activeKey === 'gallery' && <GalleryModule project={p} />}
          {activeKey === 'documents' && <DocumentsModule project={p} />}
          {activeKey === 'workers' && <WorkersModule project={p} />}
          {activeKey === 'materials' && <MaterialsModule project={p} />}
          {activeKey === 'equipment' && <EquipmentModule project={p} />}
          {activeKey === 'qa-qc' && <QaQcModule project={p} />}
          {activeKey === 'safety' && <SafetyModule project={p} />}
          {activeKey === 'expenses' && <ExpensesModule project={p} />}
        </main>
      </div>

      {editing && <ProjectForm project={p} onClose={() => setEditing(false)} />}
    </div>
  );
}
