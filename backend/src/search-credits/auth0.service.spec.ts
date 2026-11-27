import { generateKeyPairSync } from 'crypto';
import jwt from 'jsonwebtoken';
import { Auth0Service } from './auth0.service';

describe('Auth0Service', () => {
  function createConfig(overrides: Record<string, string | undefined> = {}) {
    const values: Record<string, string | undefined> = {
      AUTH0_DOMAIN: 'example.us.auth0.com',
      AUTH0_AUDIENCE: 'https://api.lastberth.com',
      ...overrides,
    };
    return {
      get: jest.fn((key: string) => values[key]),
    };
  }

  it('returns null gracefully when Auth0 is unconfigured', async () => {
    const svc = new Auth0Service(
      createConfig({ AUTH0_DOMAIN: undefined }) as never,
    );
    expect(svc.configured).toBe(false);
    await expect(svc.verifyAccessToken('anything')).resolves.toBeNull();
    await expect(svc.fetchUserProfile('anything')).resolves.toBeNull();
  });

  it('verifies a valid RS256 Auth0 JWT using fetched JWKS and caches keys', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const jwk = publicKey.export({ format: 'jwk' }) as Record<string, string>;
    const svc = new Auth0Service(createConfig() as never);
    const httpGet = jest.fn().mockResolvedValue({
      data: {
        keys: [{ ...jwk, kid: 'key-1', kty: 'RSA' }],
      },
    });
    (svc as unknown as { http: { get: typeof httpGet } }).http = {
      get: httpGet,
    };

    const token = jwt.sign(
      {
        sub: 'sms|user-123',
        phone_number: '+919876543210',
        email: 'rider@lastberth.com',
      },
      privateKey,
      {
        algorithm: 'RS256',
        keyid: 'key-1',
        audience: 'https://api.lastberth.com',
        issuer: 'https://example.us.auth0.com/',
        expiresIn: '10m',
      },
    );

    const identity = await svc.verifyAccessToken(token);
    expect(identity).toEqual({
      sub: 'sms|user-123',
      phoneNumber: '+919876543210',
      email: 'rider@lastberth.com',
    });

    // Wrong audience rejects cleanly to null without throwing.
    const badToken = jwt.sign({ sub: 'sms|bad' }, privateKey, {
      algorithm: 'RS256',
      keyid: 'key-1',
      audience: 'https://wrong-audience.example.com',
      issuer: 'https://example.us.auth0.com/',
      expiresIn: '10m',
    });
    await expect(svc.verifyAccessToken(badToken)).resolves.toBeNull();
    // Second verification reused the cached JWKS map.
    expect(httpGet).toHaveBeenCalledTimes(1);
  });

  it('loads userinfo lazily and handles upstream failures safely', async () => {
    const svc = new Auth0Service(createConfig() as never);
    const httpGet = jest
      .fn()
      .mockResolvedValueOnce({
        data: { sub: 'sms|abc', phone_number: '+919999999999', email: null },
      })
      .mockRejectedValueOnce(new Error('network error'));
    (svc as unknown as { http: { get: typeof httpGet } }).http = {
      get: httpGet,
    };

    await expect(svc.fetchUserProfile('tok-1')).resolves.toEqual({
      sub: 'sms|abc',
      phoneNumber: '+919999999999',
      email: null,
    });
    await expect(svc.fetchUserProfile('tok-2')).resolves.toBeNull();
  });
});
