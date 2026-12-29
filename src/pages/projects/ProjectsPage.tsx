import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, CalendarDays, MapPin, Plus, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useApiQuery } from '@/hooks/use-api';
import { can, isAdmin } from '@/lib/access';
import { date, money } from '@/lib/format';
import type { Project } from '@/lib/types';
import { Button, Empty, ErrorNote, FilterBar, PageHeader, Progress, SearchBox, Select, Spinner, StatusBadge } from '@/components/erp/ui';
import { PROJECT_STATUS_OPTIONS, ProjectForm } from './ProjectForm';

export default function ProjectsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const { data, isLoading, error } = useApiQuery<Project[]>('/projects', { search: search.trim(), status });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        subtitle={isAdmin(user) ? 'Every construction site, its client, budget and team' : 'Sites you are working on'}
        actions={
          can(user, 'projects', 'CREATE') && (
            <Button icon={Plus} onClick={() => setCreating(true)}>
              New project
            </Button>
          )
        }
      />
      <FilterBar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search name, code, site, city…" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={PROJECT_STATUS_OPTIONS} />
      </FilterBar>

      {error ? (
        <ErrorNote error={error} />
      ) : isLoading ? (
        <Spinner />
      ) : !data?.length ? (
        <div className="stats-card">
          <Empty title="No projects found" hint={isAdmin(user) ? 'Create a project or convert an approved quotation.' : undefined} />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {data.map((p) => (
            <button key={p.id} onClick={() => navigate(`/projects/${p.id}`)} className="stats-card text-left flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5 text-primary" />
                </div>
                <StatusBadge status={p.status} />
              </div>
              <div>
                <p className="text-[11px] font-mono text-muted-foreground">{p.code}</p>
                <h3 className="font-semibold text-foreground leading-snug">{p.name}</h3>
                <p className="text-xs text-muted-foreground mt-1">{p.client?.name ?? 'No client'}</p>
              </div>
              <div className="space-y-1.5 text-xs text-muted-foreground">
                {(p.site_name || p.city) && (
                  <p className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    {[p.site_name, p.city].filter(Boolean).join(', ')}
                  </p>
                )}
                <p className="flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5" />
                  {date(p.start_date)} → {date(p.expected_end_date)}
                </p>
                <p className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  {p._count?.members ?? 0} team · {p._count?.tasks ?? 0} tasks
                </p>
              </div>
              <div className="mt-auto space-y-2">
                <Progress value={p.progress} />
                <p className="text-xs text-muted-foreground">
                  Budget <span className="font-semibold text-foreground">{money(p.budget)}</span>
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
      {creating && <ProjectForm project={null} onClose={() => setCreating(false)} onSaved={(id) => id && navigate(`/projects/${id}`)} />}
    </div>
  );
}
