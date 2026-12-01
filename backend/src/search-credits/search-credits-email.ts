import { CREDIT_PACK_QUANTITY } from './search-credits.constants';

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const shell = (
  title: string,
  preview: string,
  body: string,
): string => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0; padding:0; background:#f8fafc; color:#0f172a; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <div style="display:none; max-height:0; overflow:hidden;">${escapeHtml(preview)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;">
    <tr>
      <td align="center" style="padding:32px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; border-radius:16px; border:1px solid #e2e8f0; background:#ffffff;">
          <tr>
            <td style="padding:20px 24px; border-bottom:1px solid #f1f5f9;">
              <a href="https://lastberth.com" style="color:#2563eb; font-size:20px; font-weight:700; text-decoration:none;">LastBerth</a>
            </td>
          </tr>
          <tr><td style="padding:24px;">${body}</td></tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

const greeting = (name?: string | null): string => {
  const trimmed = name?.trim();
  return trimmed ? `Hi ${escapeHtml(trimmed)},` : 'Hi,';
};

export function renderSearchCreditsPurchaseEmail(params: {
  name?: string | null;
  credits: number;
  bonusCredits?: number | null;
  bonusReason?: string | null;
  amountInr: number;
  purchaseRef: string;
}): { subject: string; html: string } {
  const bonus =
    params.bonusCredits && params.bonusCredits > 0
      ? params.bonusCredits
      : Math.max(0, params.credits - CREDIT_PACK_QUANTITY);
  const reason = params.bonusReason?.trim();
  const bonusLine =
    bonus > 0
      ? `<p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#047857;">That includes ${bonus} bonus credits${reason ? ` from the ${escapeHtml(reason)}` : ''}.</p>`
      : '';
  return {
    subject: 'Your LastBerth search credits purchase is confirmed',
    html: shell(
      'Search credits purchase confirmed',
      `You successfully purchased ${params.credits} search credits.`,
      `<p style="margin:0 0 12px; font-size:14px; line-height:1.6; color:#334155;">${greeting(params.name)}</p>
       <h1 style="margin:0 0 12px; font-size:24px; line-height:1.3; color:#0f172a;">You purchased your search credits successfully</h1>
       <p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#334155;">₹${params.amountInr} is paid and <strong>${params.credits} search credits</strong> are now on your account. Credits never expire. Failed searches are never deducted.</p>
       ${bonusLine}
       <p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#334155;">Your free trial searches stay separate. Buying credits does not use them up.</p>
       <p style="margin:0 0 20px; font-size:13px; color:#64748b;">Reference ${escapeHtml(params.purchaseRef)}</p>
       <a href="https://lastberth.com/search-credits" style="display:inline-block; padding:12px 18px; border-radius:10px; background:#2563eb; color:#ffffff; font-size:14px; font-weight:700; text-decoration:none;">View your credits</a>`,
    ),
  };
}

export function renderSearchCreditsBonusEmail(params: {
  credits: number;
  balance: number;
}): { subject: string; html: string } {
  return {
    subject: 'FREE BONUS CREDITS - LastBerth',
    html: shell(
      'Bonus search credits',
      `We gave you ${params.credits} bonus search credits for free. Your balance is ${params.balance}.`,
      `<h1 style="margin:0 0 12px; font-size:24px; line-height:1.3; color:#0f172a;">Bonus credits, on us</h1>
       <p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#334155;">We love people like you. We have given you <strong>${params.credits} bonus search credits</strong> for free. Congrats — they are already on your account and they never expire.</p>
       <p style="margin:0 0 20px; font-size:14px; line-height:1.6; color:#334155;">Your balance is now <strong>${params.balance} search credits</strong>.</p>
       <a href="https://lastberth.com" style="display:inline-block; padding:12px 18px; border-radius:10px; background:#2563eb; color:#ffffff; font-size:14px; font-weight:700; text-decoration:none;">Search trains</a>`,
    ),
  };
}
