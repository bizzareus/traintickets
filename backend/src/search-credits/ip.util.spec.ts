import type { Request } from 'express';
import { hashIp, ipDisplay, normalizeIp, resolveClientIp } from './ip.util';

describe('ip.util', () => {
  const prevSalt = process.env.SEARCH_CREDITS_IP_SALT;

  afterEach(() => {
    if (prevSalt === undefined) delete process.env.SEARCH_CREDITS_IP_SALT;
    else process.env.SEARCH_CREDITS_IP_SALT = prevSalt;
  });

  it('canonicalizes IPv4-mapped IPv6 and zone identifiers', () => {
    expect(normalizeIp('::ffff:192.0.2.1')).toBe('192.0.2.1');
    expect(normalizeIp('fe80::1%eth0')).toBe('fe80::1');
    expect(normalizeIp('  ::FFFF:203.0.113.5  ')).toBe('203.0.113.5');
    expect(normalizeIp('')).toBe('unknown');
  });

  it('prefers Express req.ip and falls back to first X-Forwarded-For entry', () => {
    expect(
      resolveClientIp({
        ip: '::ffff:198.51.100.7',
        headers: { 'x-forwarded-for': '1.1.1.1' },
      } as unknown as Request),
    ).toBe('198.51.100.7');

    expect(
      resolveClientIp({
        ip: '',
        headers: { 'x-forwarded-for': '198.51.100.8, 10.0.0.1' },
      } as unknown as Request),
    ).toBe('198.51.100.8');

    expect(
      resolveClientIp({ ip: undefined, headers: {} } as unknown as Request),
    ).toBe('unknown');
  });

  it('produces matching SHA-256 hashes for equivalent IP representations', () => {
    process.env.SEARCH_CREDITS_IP_SALT = 'unit-test-salt';
    const h1 = hashIp('203.0.113.9');
    const h2 = hashIp('::ffff:203.0.113.9');
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });

  it('truncates client IP safely for admin display', () => {
    expect(ipDisplay('203.0.113.99')).toBe('203.0.113.*');
    expect(ipDisplay('2001:db8:85a3::8a2e:370:7334')).toBe(
      '2001:db8:85a3:*:*:*',
    );
    expect(ipDisplay('')).toBe('unknown');
  });
});
