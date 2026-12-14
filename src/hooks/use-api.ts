import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';

/**
 * GET wrapper. The query key is [path, params], so invalidating a root path
 * (e.g. '/tasks') refetches every list and detail under it.
 */
export function useApiQuery<T>(
  path: string | null,
  params?: Record<string, unknown>,
  options?: Omit<UseQueryOptions<T>, 'queryKey' | 'queryFn'>,
) {
  return useQuery<T>({
    queryKey: [path, params ?? {}],
    queryFn: () => api.get<T>(path!, params),
    ...options,
    enabled: path !== null && (options?.enabled ?? true),
  });
}

export type ActionVars = {
  method: 'post' | 'put' | 'patch' | 'del';
  path: string;
  body?: unknown;
  /** Toast text on success; false for none. */
  success?: string | false;
};

/**
 * One mutation hook for every write. After success it toasts, then refetches
 * all cached queries under the given root paths (and the dashboard).
 *
 *   const act = useAction(['/tasks']);
 *   act.mutate({ method: 'post', path: `/tasks/${id}/start`, success: 'Task started' }, { onSuccess: close });
 */
export function useAction(invalidate: string[] = []) {
  const qc = useQueryClient();
  return useMutation<{ id?: number } | undefined, Error, ActionVars>({
    mutationFn: ({ method, path, body }) => (method === 'del' ? api.del<{ id?: number }>(path) : api[method]<{ id?: number }>(path, body ?? {})),
    onSuccess: (_data, vars) => {
      const roots = [...invalidate, '/dashboard'];
      qc.invalidateQueries({
        predicate: (q) => {
          const key = q.queryKey[0];
          return typeof key === 'string' && roots.some((r) => key.startsWith(r));
        },
      });
      if (vars.success !== false) toast.success(vars.success ?? 'Saved');
    },
    onError: (err) => toast.error(err.message),
  });
}
