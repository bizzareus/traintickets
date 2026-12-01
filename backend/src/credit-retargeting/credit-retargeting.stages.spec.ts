import { dueStage } from './credit-retargeting.stages';

const MINUTE = 60_000;
const anchorCreatedAt = new Date('2026-12-01T00:00:00Z');
const at = (minutes: number) =>
  new Date(anchorCreatedAt.getTime() + minutes * MINUTE);
const reminded = { quotaExtendedAt: null, discountOfferedAt: null };

describe('dueStage', () => {
  it.each([
    [10, null, null],
    [15, null, 'REMINDER'],
    [74, null, 'REMINDER'],
    [75, null, null],
  ])(
    'first email at %i min (no journey) -> %s',
    (minutes, journey, expected) => {
      expect(dueStage(journey, anchorCreatedAt, at(minutes))).toBe(expected);
    },
  );

  it('sends the quota extension at 1 hour once reminded', () => {
    expect(dueStage(reminded, anchorCreatedAt, at(59))).toBeNull();
    expect(dueStage(reminded, anchorCreatedAt, at(60))).toBe('QUOTA_EXTENSION');
    expect(dueStage(reminded, anchorCreatedAt, at(120))).toBeNull();
  });

  it('never sends the quota extension before the reminder', () => {
    expect(dueStage(null, anchorCreatedAt, at(90))).toBeNull();
  });

  it('sends the discount at 12 hours and only once', () => {
    const extended = { ...reminded, quotaExtendedAt: at(61) };
    expect(dueStage(extended, anchorCreatedAt, at(11 * 60))).toBeNull();
    expect(dueStage(extended, anchorCreatedAt, at(12 * 60))).toBe(
      'DISCOUNT_OFFER',
    );
    expect(
      dueStage(
        { ...extended, discountOfferedAt: at(12 * 60) },
        anchorCreatedAt,
        at(12 * 60 + 5),
      ),
    ).toBeNull();
  });

  it('still offers the discount when the quota stage was skipped', () => {
    expect(dueStage(reminded, anchorCreatedAt, at(12 * 60 + 10))).toBe(
      'DISCOUNT_OFFER',
    );
  });

  it('skips stages whose window passed (no burst after downtime)', () => {
    expect(dueStage(reminded, anchorCreatedAt, at(13 * 60 + 1))).toBeNull();
  });
});
