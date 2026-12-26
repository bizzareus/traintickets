import { expiresAtFromJwt } from './flight-jwt';

function jwtWithPayload(payload: unknown): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'none' })}.${encode(payload)}.sig`;
}

describe('expiresAtFromJwt', () => {
  it('reads a numeric exp claim', () => {
    expect(expiresAtFromJwt(jwtWithPayload({ exp: 1_800_000_000 }))).toEqual(
      new Date(1_800_000_000 * 1000),
    );
  });

  it('returns null when exp is missing or the token is malformed', () => {
    expect(expiresAtFromJwt(jwtWithPayload({ sub: 'flight' }))).toBeNull();
    expect(expiresAtFromJwt('not-a-jwt')).toBeNull();
    expect(expiresAtFromJwt(jwtWithPayload({ exp: 'soon' }))).toBeNull();
  });
});
