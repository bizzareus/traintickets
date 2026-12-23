import {
  notificationAttemptLimit,
  notificationTaskUpdate,
} from './notification-task-state';

describe('notification task state', () => {
  const task = { emailRetryCount: 0 };
  const contact = { email: 'test@example.com' };
  const now = new Date('2026-09-29T00:05:00Z');

  it.each([0, 1, 2, 3, 4, 5, 6, 7])(
    'keeps paid notifications retryable after %s previous failures',
    (failures) => {
      const update = notificationTaskUpdate(
        { emailRetryCount: failures },
        contact,
        { emailSent: false },
        now,
        notificationAttemptLimit(true),
      );
      expect(update).toMatchObject({
        emailStatus: 'pending_retry',
        emailRetryCount: { increment: 1 },
      });
    },
  );

  it('exhausts paid delivery only after the initial attempt plus eight retries', () => {
    expect(notificationAttemptLimit(true)).toBe(9);
    expect(
      notificationTaskUpdate(
        { emailRetryCount: 8 },
        contact,
        { emailSent: false },
        now,
        notificationAttemptLimit(true),
      ),
    ).toMatchObject({ emailStatus: 'unsend' });
  });

  it('still records success on the last paid retry without incrementing failures', () => {
    const update = notificationTaskUpdate(
      { emailRetryCount: 8 },
      contact,
      { emailSent: true },
      now,
      notificationAttemptLimit(true),
    );
    expect(update).toMatchObject({
      emailStatus: 'sent',
      emailNotifiedAt: now,
    });
    expect(update.emailRetryCount).toBeUndefined();
  });

  it('records accepted email delivery', () => {
    expect(
      notificationTaskUpdate(task, contact, { emailSent: true }, now),
    ).toEqual({
      notificationLastAttemptAt: now,
      emailStatus: 'sent',
      emailNotifiedAt: now,
    });
  });
  it('suppression neither consumes a retry nor invents a send timestamp', () => {
    expect(
      notificationTaskUpdate(
        task,
        contact,
        { emailSent: false, emailSuppressed: true },
        now,
      ),
    ).toEqual({
      notificationLastAttemptAt: now,
      emailStatus: 'suppressed',
    });
  });
  it('bounds email failures to three attempts', () => {
    const update = notificationTaskUpdate(
      { emailRetryCount: 2 },
      contact,
      { emailSent: false },
      now,
    );
    expect(update).toMatchObject({
      emailStatus: 'unsend',
      emailRetryCount: { increment: 1 },
    });
    expect(update.emailNotifiedAt).toBeUndefined();
  });
  it('does not modify email state when no email was attempted', () => {
    expect(notificationTaskUpdate(task, {}, { emailSent: false }, now)).toEqual(
      {
        notificationLastAttemptAt: now,
      },
    );
  });
});
