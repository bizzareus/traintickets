const JWT_RE = /eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g;

type FlightJwtClaims = {
  exp?: unknown;
  nameid?: string;
  sub?: string;
  iss?: string;
};

/** Read an unsigned JWT payload. Signature is not verified. */
export function decodeFlightJwt(token: string): FlightJwtClaims | null {
  const payloadPart = token.split('.')[1];
  if (!payloadPart) return null;
  try {
    return JSON.parse(
      Buffer.from(payloadPart, 'base64url').toString('utf8'),
    ) as FlightJwtClaims | null;
  } catch {
    return null;
  }
}

/** Read `exp` from an unsigned JWT payload. Signature is not verified. */
export function expiresAtFromJwt(token: string): Date | null {
  const exp = decodeFlightJwt(token)?.exp;
  return typeof exp === 'number' && Number.isFinite(exp)
    ? new Date(exp * 1000)
    : null;
}

/**
 * Find a renewed JWT in a response (headers or body). Only tokens for the same
 * user and issuer that expire after `current` and after `minExpiry` qualify.
 */
export function findRenewedJwt(
  response: string,
  current: string,
  minExpiry = 0,
) {
  const previous = decodeFlightJwt(current);
  if (!previous?.nameid && !previous?.sub) return undefined;
  const floor = Math.max(expiresAtFromJwt(current)?.getTime() ?? 0, minExpiry);
  return [...new Set(response.match(JWT_RE) ?? [])]
    .filter((jwt) => {
      const claims = decodeFlightJwt(jwt);
      return (
        claims?.nameid === previous.nameid &&
        claims?.sub === previous.sub &&
        claims?.iss === previous.iss
      );
    })
    .map((jwt) => ({ jwt, expiresAt: expiresAtFromJwt(jwt) }))
    .filter(
      (candidate): candidate is { jwt: string; expiresAt: Date } =>
        (candidate.expiresAt?.getTime() ?? 0) > floor,
    )
    .sort((a, b) => b.expiresAt.getTime() - a.expiresAt.getTime())[0];
}
