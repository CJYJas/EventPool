export function replaceLiveCollections<
  T extends {
    clubs: unknown[];
    resources: unknown[];
    events: unknown[];
    requests: unknown[];
    accessRequests: unknown[];
  },
>(
  current: T,
  live: Pick<T, 'clubs' | 'resources' | 'events' | 'requests'>
): T {
  return {
    ...current,
    ...live,
    accessRequests: current.accessRequests,
  };
}
