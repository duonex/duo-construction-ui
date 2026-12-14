import { useState } from 'react';
import { useAction } from '@/hooks/use-api';
import { useMasterOptions } from '@/hooks/use-lookups';
import { nullify, toInputDate } from '@/lib/format';
import type { Project } from '@/lib/types';
import { Button, Input, Modal, Select, TextArea } from '@/components/erp/ui';

export const PROJECT_STATUS_OPTIONS = [
  { value: 'PLANNING', label: 'Planning' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'ON_HOLD', label: 'On hold' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

/** Create / edit a project (Admin). */
export function ProjectForm({ project, onClose, onSaved }: { project: Project | null; onClose: () => void; onSaved?: (id?: number) => void }) {
  const clients = useMasterOptions('CLIENT');
  const act = useAction(['/projects']);
  const [f, setF] = useState({
    name: project?.name ?? '',
    client_id: project?.client_id?.toString() ?? '',
    project_type: project?.project_type ?? '',
    status: project?.status ?? 'PLANNING',
    site_name: project?.site_name ?? '',
    site_address: project?.site_address ?? '',
    city: project?.city ?? '',
    total_sqft: project?.total_sqft?.toString() ?? '',
    budget: project?.budget?.toString() ?? '',
    start_date: toInputDate(project?.start_date),
    expected_end_date: toInputDate(project?.expected_end_date),
    actual_end_date: toInputDate(project?.actual_end_date),
    description: project?.description ?? '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      ...nullify(f),
      client_id: f.client_id ? Number(f.client_id) : null,
      total_sqft: f.total_sqft === '' ? null : Number(f.total_sqft),
      budget: f.budget === '' ? 0 : Number(f.budget),
    };
    act.mutate(
      project
        ? { method: 'put', path: `/projects/${project.id}`, body, success: 'Project updated' }
        : { method: 'post', path: '/projects', body, success: 'Project created' },
      { onSuccess: (data) => (onClose(), onSaved?.(data?.id)) },
    );
  };

  return (
    <Modal
      title={project ? 'Edit project' : 'New project'}
      subtitle={project?.code}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="project-form" loading={act.isPending}>
            {project ? 'Save changes' : 'Create project'}
          </Button>
        </>
      }
    >
      <form id="project-form" onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input label="Project name" required value={f.name} onChange={set('name')} className="sm:col-span-2" />
        <Select label="Client" value={f.client_id} onChange={set('client_id')} placeholder="— No client —" options={clients.options} />
        <Input label="Project type" placeholder="Residential, Commercial…" value={f.project_type} onChange={set('project_type')} />
        <Select label="Status" value={f.status} onChange={set('status')} options={PROJECT_STATUS_OPTIONS} />
        <Input label="Budget (₹)" type="number" min="0" step="0.01" value={f.budget} onChange={set('budget')} />
        <Input label="Site name" value={f.site_name} onChange={set('site_name')} />
        <Input label="City" value={f.city} onChange={set('city')} />
        <TextArea label="Site address" rows={2} value={f.site_address} onChange={set('site_address')} className="sm:col-span-2" />
        <Input label="Built-up area (sq.ft)" type="number" min="0" step="0.01" value={f.total_sqft} onChange={set('total_sqft')} />
        <Input label="Start date" type="date" value={f.start_date} onChange={set('start_date')} />
        <Input label="Expected completion" type="date" value={f.expected_end_date} onChange={set('expected_end_date')} />
        {project && <Input label="Actual completion" type="date" value={f.actual_end_date} onChange={set('actual_end_date')} />}
        <TextArea label="Description" value={f.description} onChange={set('description')} className="sm:col-span-2" />
      </form>
    </Modal>
  );
}
