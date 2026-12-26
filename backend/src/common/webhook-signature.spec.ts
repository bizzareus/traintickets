import { secretsEqual } from './webhook-signature';

describe('secretsEqual', () => {
  it('accepts matching secrets and rejects mismatches or empties', () => {
    expect(secretsEqual('same-secret', 'same-secret')).toBe(true);
    expect(secretsEqual('same-secret', 'other-secret')).toBe(false);
    expect(secretsEqual('short', 'much-longer-secret')).toBe(false);
    expect(secretsEqual(undefined, 'same-secret')).toBe(false);
    expect(secretsEqual('same-secret', undefined)).toBe(false);
  });
});
