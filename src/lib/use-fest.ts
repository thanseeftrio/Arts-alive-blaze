import { queryOptions, useQuery } from "@tanstack/react-query";
import { fetchFestData } from "./fest-api";
import { createInitialFestState } from "./fest-data";

export const festQueryOptions = queryOptions({
  queryKey: ["fest-data"],
  queryFn: () => fetchFestData(),
  staleTime: 8_000,
  refetchInterval: 15_000,
});

export function useFestData() {
  const query = useQuery(festQueryOptions);
  const state = query.data?.state ?? createInitialFestState();
  return {
    ...query,
    state,
    supabaseConnected: query.data?.supabaseConnected ?? false,
    supabaseError: query.data?.supabaseError,
  };
}
