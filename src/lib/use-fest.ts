import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { fetchFestData, getFestSupabaseClient } from "./fest-api";
import { createInitialFestState, type FestState } from "./fest-data";

export const festQueryOptions = queryOptions({
  queryKey: ["fest-data"],
  queryFn: () => fetchFestData(),
  staleTime: 1_500,
  refetchInterval: 3_000,
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
});

export function useFestRealtimeSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const supabase = getFestSupabaseClient();

    const channel = supabase
      .channel("arts-alive-blaze8-live")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "fest_state",
        },
        (payload) => {
          const nextRow = payload.new as { state?: FestState } | undefined;
          if (nextRow?.state) {
            queryClient.setQueryData(["fest-data"], {
              state: nextRow.state,
              supabaseConnected: true,
            });
          } else {
            void queryClient.invalidateQueries({ queryKey: ["fest-data"] });
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "portal_pulse",
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
          void queryClient.invalidateQueries({ queryKey: ["judge-dashboard"] });
          void queryClient.invalidateQueries({ queryKey: ["fest-data"] });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);
}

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
