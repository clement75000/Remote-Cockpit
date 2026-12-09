import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseQueryResult,
} from '@tanstack/react-query';
import type { z } from 'zod';
import { getJson } from './http-client';
import { usePairingStore } from '../state/pairing-store';

/** Whether this device holds a pairing token: server queries wait for it. */
export const usePaired = (): boolean => usePairingStore((state) => state.token !== null);

/**
 * A paired-only server query of `path`, bootstrapped over REST and then kept current by the
 * WebSocket through the telemetry bridge (docs §16.2): `staleTime: Infinity` prevents redundant
 * refetches while the socket is up, and a failure is not retried. `pick` keeps one part of the
 * answer, as the bridge writes it.
 */
export function useLiveQuery<S extends z.ZodType>(
  queryKey: QueryKey,
  path: string,
  schema: S,
): UseQueryResult<z.infer<S>>;
export function useLiveQuery<S extends z.ZodType, T>(
  queryKey: QueryKey,
  path: string,
  schema: S,
  pick: (answer: z.infer<S>) => T,
): UseQueryResult<T>;
export function useLiveQuery(
  queryKey: QueryKey,
  path: string,
  schema: z.ZodType,
  pick: (answer: unknown) => unknown = (answer) => answer,
): UseQueryResult {
  const paired = usePaired();
  return useQuery({
    queryKey,
    queryFn: async ({ signal }) => pick(await getJson(path, schema, signal)),
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}

/** A query only the WebSocket fills: never fetched, `empty` until the first push. */
export function usePushedQuery<T>(queryKey: QueryKey, empty: T): UseQueryResult<T> {
  return useQuery({ queryKey, queryFn: () => empty, staleTime: Infinity });
}

interface OptimisticMutation<T, V> {
  readonly queryKey: QueryKey;
  readonly mutationKey: QueryKey;
  readonly mutationFn: (variables: V) => Promise<T>;
  /** The cached value as it will be once the server applies `variables`. */
  readonly apply: (previous: T, variables: V) => T;
}

/**
 * A change shown at once (docs/architecture/12-state-management.md §16.3): the server's answer
 * (or its push) then replaces it, and a failure rolls back.
 */
export function useOptimisticMutation<T, V>({
  queryKey,
  mutationKey,
  mutationFn,
  apply,
}: OptimisticMutation<T, V>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey,
    mutationFn,
    onMutate: async (variables: V) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<T>(queryKey);
      if (previous) queryClient.setQueryData(queryKey, apply(previous, variables));
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
    },
    onSuccess: (answer) => {
      // A later change still in flight keeps its optimistic value; its own answer follows.
      if (queryClient.isMutating({ mutationKey }) <= 1) queryClient.setQueryData(queryKey, answer);
    },
  });
}
