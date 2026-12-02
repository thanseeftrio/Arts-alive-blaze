import { queryOptions, useQuery } from "@tanstack/react-query";
import { createInitialFestState } from "./fest-data";
import { getFestData } from "./fest.functions";

export const festQueryOptions = queryOptions({
  queryKey: ["fest-data"],
  queryFn: () => getFestData(),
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
