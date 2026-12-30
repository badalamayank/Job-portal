import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthProvider';
import { api, queryString } from './client';
import type { MyCompany, Page, Resume } from './types';

/** Loads a cursor-paginated list and joins the pages into one array. */
export function usePages<T>(key: QueryKey, path: string, filters: Record<string, string | number | null | undefined> = {}) {
  const query = useInfiniteQuery({
    queryKey: [...key, filters],
    queryFn: ({ pageParam }) => api.get<Page<T>>(`${path}${queryString({ ...filters, cursor: pageParam })}`),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  return { ...query, items: query.data?.pages.flatMap((p) => p.items) };
}

/** A mutation that refreshes the given queries when it succeeds. */
export function useAction<Input = void, Output = unknown>(action: (input: Input) => Promise<Output>, refresh: QueryKey[]) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: () => Promise.all(refresh.map((queryKey) => client.invalidateQueries({ queryKey }))),
  });
}

export const useMyCompanies = () =>
  useQuery({ queryKey: ['companies', 'mine'], queryFn: () => api.get<MyCompany[]>('/companies/mine') });

export const useResumes = (enabled = true) =>
  useQuery({ queryKey: ['resumes'], queryFn: () => api.get<Resume[]>('/resumes'), enabled });

export function useAppliedJobs() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['applications', 'job-ids'],
    queryFn: () => api.get<{ jobId: string; applicationId: string }[]>('/applied-jobs'),
    enabled: user?.role === 'candidate',
  });
}

export async function openResume(id: string) {
  const { url } = await api.get<{ url: string }>(`/resumes/${id}/link`);
  window.location.assign(url); // Sent as an attachment, so the page stays where it is.
}
