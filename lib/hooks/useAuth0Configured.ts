"use client";

import { useEffect, useState } from "react";
import { fetchAuth0ProfileState } from "@/lib/search-credits";

/**
 * Whether this deployment has Auth0 sign-in wired up. `null` while probing.
 * `/auth/login` is served by the Auth0 middleware only when the server has
 * `AUTH0_*` env vars; otherwise the route falls through to Next and renders
 * the 404 page, so callers must not link there until this resolves `true`.
 */
export function useAuth0Configured(): boolean | null {
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    void fetchAuth0ProfileState().then(({ authConfigured }) => {
      if (active) setConfigured(authConfigured);
    });
    return () => {
      active = false;
    };
  }, []);

  return configured;
}
