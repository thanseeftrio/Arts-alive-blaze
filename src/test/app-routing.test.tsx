import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

describe("Arts alive Blaze 8.0 routing", () => {
  const paths = ["/", "/results", "/competitions", "/students", "/admin", "/judge"] as const;

  for (const path of paths) {
    it(`matches ${path} instead of falling back to not found`, () => {
      const router = createRouter({
        routeTree,
        context: { queryClient: new QueryClient() },
      });
      const matches = router.matchRoutes(path);
      expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
    });
  }
});
