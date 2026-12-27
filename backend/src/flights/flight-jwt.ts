/** Read `exp` from an unsigned JWT payload. Signature is not verified. */
export function expiresAtFromJwt(token: string): Date | null {
  const payloadPart = token.split('.')[1];
  if (!payloadPart) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(payloadPart, 'base64url').toString('utf8'),
    ) as { exp?: unknown };
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
      return null;
    }
    return new Date(payload.exp * 1000);
  } catch {
    return null;
  }
}
