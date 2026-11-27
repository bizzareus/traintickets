import { Auth0Client } from "@auth0/nextjs-auth0/server";

let cachedAuth0: Auth0Client | null = null;

/**
 * Auth0 Regular Web Application session, constructed lazily so unconfigured
 * local/dev environments don't emit constructor warnings on startup.
 */
export function getAuth0Client(): Auth0Client {
  if (!cachedAuth0) {
    cachedAuth0 = new Auth0Client({
      routes: {
        callback: "/callback",
      },
      noContentProfileResponseWhenUnauthenticated: true,
      authorizationParameters: {
        audience: "https://api.lastberth.com",
        scope: "openid profile email phone",
      },
    });
  }
  return cachedAuth0;
}
