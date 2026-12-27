import { escapeHtml } from '../notification.helpers';

export type CreditRetargetingStage =
  'REMINDER' | 'QUOTA_EXTENSION' | 'DISCOUNT_OFFER';

export interface CreditRetargetingTemplateParams {
  stage: CreditRetargetingStage;
  /** LastBerth checkout page. The Muzobox link is loaded inside that page. */
  payUrl: string;
  /** Amount payable for the pack behind `payUrl`, in rupees. */
  amount: number;
  /**
   * Pre-discount pack price the user was shown (PostHog experiment / anchor
   * purchase). Required for DISCOUNT_OFFER so "instead of ₹X" is not hardcoded.
   */
  originalAmount?: number;
  credits: number;
  unsubscribeUrl: string;
}

interface StageCopy {
  subject: string;
  badge: string;
  heading: string;
  body: string;
  cta: string;
}

const STAGE_COPY: Record<
  CreditRetargetingStage,
  (p: CreditRetargetingTemplateParams) => StageCopy
> = {
  REMINDER: ({ amount, credits }) => ({
    subject: 'Your LastBerth credits payment is pending',
    badge: 'PAYMENT PENDING',
    heading: 'Finish your payment to unlock your search credits',
    body: `You started buying <strong>${credits} search credits</strong> for ₹${amount} but the payment is still pending. Pick up right where you left off.`,
    cta: `Complete payment (₹${amount})`,
  }),
  QUOTA_EXTENSION: ({ amount, credits }) => ({
    subject: "We've extended your LastBerth trial by 3 more searches",
    badge: 'TRIAL EXTENDED',
    heading: 'We added 3 more free searches for you',
    body: `Your payment is still pending, so we've reset your free search quota and extended your trial by <strong>3 more searches</strong>. Ready for more? Get <strong>${credits} credits</strong> for ₹${amount}.`,
    cta: `Get ${credits} credits (₹${amount})`,
  }),
  DISCOUNT_OFFER: ({ amount, credits, originalAmount }) => {
    const was = originalAmount ?? amount;
    return {
      subject: 'Get 20% off your LastBerth search credits',
      badge: '20% OFF, JUST FOR YOU',
      heading: `${credits} search credits for just ₹${amount}`,
      body: `Still thinking it over? Here's <strong>20% off</strong> your purchase, available only to you. Pay ₹${amount} instead of ₹${was} for <strong>${credits} credits</strong>.`,
      cta: `Pay ₹${amount} and save 20%`,
    };
  },
};

export function getCreditRetargetingSubject(
  params: CreditRetargetingTemplateParams,
): string {
  return STAGE_COPY[params.stage](params).subject;
}

export function renderCreditRetargetingHtml(
  params: CreditRetargetingTemplateParams,
): string {
  const copy = STAGE_COPY[params.stage](params);
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(copy.subject)}</title>
</head>
<body style="margin:0; padding:0; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color:#f1f5f9; color:#0f172a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9; padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:18px; overflow:hidden;">
          <tr>
            <td style="padding:18px 26px; border-bottom:1px solid #f1f5f9;">
              <a href="https://lastberth.com" target="_blank" style="text-decoration:none; font-size:22px; font-weight:900; color:#2563eb; letter-spacing:-0.5px;">LastBerth</a>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 26px 8px;">
              <div style="display:inline-block; padding:4px 10px; background:#fef3c7; border:1px solid #fde68a; border-radius:999px; font-size:11px; font-weight:800; color:#92400e; margin-bottom:12px;">${escapeHtml(copy.badge)}</div>
              <h1 style="margin:0 0 10px; font-size:22px; font-weight:900; line-height:1.25; letter-spacing:-0.3px;">${escapeHtml(copy.heading)}</h1>
              <p style="margin:0; font-size:14px; line-height:1.55; color:#475569;">${copy.body}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 26px 28px;" align="center">
              <a href="${escapeHtml(params.payUrl)}" target="_blank" style="display:block; background:#2563eb; color:#ffffff; text-align:center; padding:15px 24px; border-radius:12px; font-size:16px; font-weight:800; text-decoration:none;">${escapeHtml(copy.cta)} &rarr;</a>
              <p style="margin:8px 0 0; font-size:12px; color:#64748b;">Opens your secure LastBerth checkout.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 26px; background:#f8fafc; border-top:1px solid #e2e8f0; text-align:center;">
              <p style="margin:0 0 6px; font-size:12px; color:#475569;">Questions? Reach us at <a href="mailto:support@lastberth.com" style="color:#2563eb; text-decoration:none; font-weight:700;">support@lastberth.com</a></p>
              <p style="margin:0; font-size:11px; color:#94a3b8; line-height:1.5;">&copy; ${year} LastBerth. We are not affiliated with IRCTC or Indian Railways. &middot; <a href="${escapeHtml(params.unsubscribeUrl)}" style="color:#94a3b8; text-decoration:underline;">Unsubscribe</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
