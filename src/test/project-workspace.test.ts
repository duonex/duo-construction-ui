import { beforeEach, describe, expect, it } from 'vitest';
import { ROLE } from '@/lib/access';
import { findProjectNavItem, projectNavFor, readWorkspaceList, writeWorkspaceList } from '@/lib/project-workspace';
import type { AuthUser, ProjectMilestone } from '@/lib/types';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 1,
    code: 'USR-1',
    master_type: 'EMPLOYEE',
    name: 'Test User',
    email: 'test@example.com',
    username: 'test',
    roles: [ROLE.ADMIN],
    ...overrides,
  };
}

describe('Project Workspace navigation & RBAC', () => {
  it('exposes all 8 existing modules plus new ERP modules to Admin', () => {
    const groups = projectNavFor(makeUser({ roles: [ROLE.ADMIN] }));
    const keys = groups.flatMap((g) => g.items.map((i) => i.key));
    expect(keys).toEqual([
      'overview',
      'boq',
      'milestones',
      'tasks',
      'site-updates',
      'gallery',
      'documents',
      'workers',
      'materials',
      'equipment',
      'qa-qc',
      'safety',
      'expenses',
    ]);
  });

  it('hides internal operations (tasks, workers, materials, equipment, safety) from Client users', () => {
    const client = makeUser({ master_type: 'CLIENT', roles: [ROLE.CLIENT] });
    const keys = projectNavFor(client).flatMap((g) => g.items.map((i) => i.key));
    expect(keys).toEqual(['overview', 'boq', 'milestones', 'site-updates', 'gallery', 'documents', 'qa-qc', 'expenses']);
  });

  it('falls back to overview when an unknown or unauthorized module key is requested', () => {
    const client = makeUser({ master_type: 'CLIENT', roles: [ROLE.CLIENT] });
    expect(findProjectNavItem(client, 'workers').key).toBe('overview');
    expect(findProjectNavItem(client, 'nonexistent').key).toBe('overview');
    expect(findProjectNavItem(client, 'milestones').key).toBe('milestones');
  });
});

describe('Project Workspace storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('persists and reads per-project module records cleanly', () => {
    const ms: ProjectMilestone = {
      id: 'ms-1',
      project_id: 42,
      phase_code: 'MS-01',
      title: 'Foundation',
      planned_start: '2026-12-15',
      planned_end: '2026-12-30',
      weightage: 25,
      progress: 50,
      status: 'IN_PROGRESS',
      billing_linked: true,
    };
    writeWorkspaceList(42, 'milestones', [ms]);
    expect(readWorkspaceList(42, 'milestones')).toEqual([ms]);
    expect(readWorkspaceList(99, 'milestones')).toEqual([]);
  });
});
