import type { ScheduleStation } from '../../irctc/irctc.service';
import {
  escapeHtml,
  buildSegmentBookUrl,
  formatSegmentRoute,
  renderRefundBannerHtml,
  type RefundInfo,
} from '../notification.helpers';

function escapeHtmlWithBreaks(text: string): string {
  return escapeHtml(text).replace(/\n/g, '<br>');
}

export function renderSeatTicketCardHtml(params: {
  ticketIndex: number;
  classTag: string;
  segmentRoute: string;
  chartStatusLabel?: string;
  availStr?: string;
  priceStr?: string;
  bookUrl: string;
}): string {
  const {
    ticketIndex,
    classTag,
    segmentRoute,
    chartStatusLabel,
    availStr,
    priceStr,
    bookUrl,
  } = params;

  const priceHtml = priceStr
    ? `<td style="vertical-align:middle; text-align:right; font-size:15px; font-weight:600; color:#0f172a;"><span style="font-size:12px; font-weight:400; color:#64748b;">approx</span> ${priceStr}</td>`
    : '';

  return `
    <tr><td style="padding:0 0 12px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:12px; border:1px solid #86efac; background:#e6ffe6; box-shadow:0 1px 3px rgba(0,0,0,0.06); overflow:hidden;">
        <tr>
          <td style="padding:16px 20px;">
            <p style="margin:0 0 10px 0; font-size:14px; font-weight:500; color:#1e293b;">Ticket ${ticketIndex}
              <span style="display:inline-block; margin-left:8px; padding:3px 10px; border-radius:8px; background:#22c55e; color:#fff; font-size:12px; font-weight:600;">${escapeHtml(classTag)}</span>
            </p>
            <p style="margin:0 0 ${chartStatusLabel ? '6px' : '10px'} 0; font-size:14px; font-weight:500; color:#1e293b;">${escapeHtml(segmentRoute)}</p>
            ${chartStatusLabel ? `<p style="margin:0 0 8px 0; font-size:12px; font-weight:600; color:#15803d;">${escapeHtmlWithBreaks(chartStatusLabel)}</p>` : ''}
            ${availStr ? `<p style="margin:10px 0 0 0; font-size:13px; font-weight:600; color:#15803d;">${escapeHtml(availStr)}</p>` : ''}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;">
              <tr>
                <td style="vertical-align:middle;">
                  <a href="${bookUrl}" style="display:inline-block; padding:12px 24px; border-radius:12px; background:#22c55e; color:#fff; font-size:15px; font-weight:600; text-decoration:none;">Book</a>
                </td>
                ${priceHtml}
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </td></tr>`;
}

export function renderNoTicketLegCardHtml(params: {
  segmentDisplay: string;
  chartLabel?: string;
  chartReleased?: boolean;
  actionButtonHtml: string;
}): string {
  const { segmentDisplay, chartLabel, chartReleased, actionButtonHtml } =
    params;

  return `
    <tr><td style="padding:0 0 12px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:12px; border:1px solid #fde68a; background:#fffbeb; box-shadow:0 1px 3px rgba(0,0,0,0.06); overflow:hidden;">
        <tr>
          <td style="padding:16px 20px;">
            <p style="margin:0 0 8px 0; font-size:14px; font-weight:600; color:#b45309;">No tickets available | Buy ticket from TTE in train</p>
            <p style="margin:0 0 8px 0; font-size:14px; font-weight:500; color:#1e293b;">${escapeHtml(segmentDisplay)}</p>
            ${chartLabel ? `<p style="margin:0 0 12px 0; font-size:13px; font-weight:600; color:${chartReleased ? '#b91c1c' : '#4338ca'};">${escapeHtmlWithBreaks(chartLabel)}</p>` : ''}
            ${actionButtonHtml}
          </td>
        </tr>
      </table>
    </td></tr>`;
}

export interface EmailCardRowParams {
  cardRowsHtml: string;
  totalPrice?: number;
  trainLabel: string;
  routeDisplay: string;
  journeyDateReadable: string;
  chartPreparationText?: string;
  partialJourneyNotice?: string;
  unsubscribeUrl?: string;
  refundInfo?: RefundInfo | null;
  phoneCallNotice?: string;
  chartVacancyUrl?: string;
}

export function renderSeatsFoundEmailHtml(params: EmailCardRowParams): string {
  const {
    cardRowsHtml,
    totalPrice,
    trainLabel,
    routeDisplay,
    journeyDateReadable,
    chartPreparationText,
    partialJourneyNotice,
    unsubscribeUrl,
    refundInfo,
    phoneCallNotice,
    chartVacancyUrl,
  } = params;

  const totalRow =
    totalPrice != null && totalPrice > 0
      ? `\n    <tr><td style="padding:16px 20px 0 0; font-size:15px; font-weight:500; color:#1e293b; text-align:right;">Total approx. fare: ~ ₹${Number(totalPrice).toLocaleString('en-IN')}</td></tr>`
      : '';

  const chartPrepLine = chartPreparationText
    ? `<p style="margin:6px 0 0 0; font-size:13px; color:#475569;">${escapeHtml(chartPreparationText)}</p>`
    : '';

  const phoneCallLine = phoneCallNotice
    ? `<p style="margin:10px 0 0 0; padding:10px 12px; border-radius:10px; background:#eff6ff; font-size:13px; line-height:1.5; color:#1e3a8a;">${escapeHtml(phoneCallNotice)}</p>`
    : '';

  const partialNoticeLine = partialJourneyNotice
    ? `<p style="margin:8px 0 0 0; font-size:13px; font-weight:500; color:#b45309; line-height:1.4;">${escapeHtml(partialJourneyNotice)}</p>`
    : '';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Seats Available - LastBerth</title>
</head>
<body style="margin:0; padding:0; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background:#f1f5f9; color:#334155;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;">
    <tr>
      <td style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; margin:0 auto; border-radius:16px; border:1px solid #e2e8f0; background:#ffffff; box-shadow:0 4px 6px -1px rgba(0,0,0,0.08); overflow:hidden;">
          <tr>
            <td style="padding:24px 24px 20px;">
              <p style="margin:0; font-size:20px; font-weight:700; color:#0f172a;">${escapeHtml(trainLabel)}</p>
              <p style="margin:8px 0 0 0; font-size:14px; color:#64748b;">${escapeHtml(routeDisplay)}</p>
              <p style="margin:8px 0 0 0; font-size:14px; color:#334155;">${escapeHtml(journeyDateReadable)}</p>
              ${partialNoticeLine}
              ${chartPrepLine}
              ${phoneCallLine}
              ${renderRefundBannerHtml(refundInfo)}
            </td>
          </tr>
          <tr>
            <td style="padding:0 24px 24px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${cardRowsHtml}
              </table>
              ${totalRow}
              ${
                chartVacancyUrl
                  ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;">
                <tr>
                  <td style="text-align:center;">
                    <a href="${escapeHtml(chartVacancyUrl)}" style="display:inline-block; padding:12px 24px; border-radius:12px; background:#2563eb; color:#ffffff; font-size:15px; font-weight:600; text-decoration:none;">View train layout</a>
                    <p style="margin:8px 0 0 0; font-size:12px; color:#64748b;">Opens the coach map with this train, date, and boarding station filled in.</p>
                  </td>
                </tr>
              </table>`
                  : ''
              }
            </td>
          </tr>
        </table>
        <p style="margin:24px 0 0 0; font-size:11px; color:#94a3b8; text-align:center;">You received this because you asked LastBerth to monitor seat availability.${
          unsubscribeUrl
            ? ` <a href="${escapeHtml(unsubscribeUrl)}" style="color:#94a3b8; text-decoration:underline;">Unsubscribe</a>`
            : ''
        }</p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderFollowUpLegEmailHtml(params: {
  trainLabel: string;
  routeDisplay: string;
  journeyDateReadable: string;
  plan: Array<{
    instruction: string;
    approx_price?: number;
    availability?: string;
    departureTime?: string | null;
    arrivalTime?: string | null;
  }>;
  stationNameMap: Map<string, string>;
  stationScheduleList?: ScheduleStation[];
  trainNumber: string;
  chartPreparationText?: string;
  unsubscribeUrl?: string;
  chartVacancyUrl?: string;
}): string {
  const {
    trainLabel,
    routeDisplay,
    journeyDateReadable,
    plan,
    stationNameMap,
    stationScheduleList,
    trainNumber,
    chartPreparationText,
    unsubscribeUrl,
    chartVacancyUrl,
  } = params;

  const cardsHtml = plan
    .map((item, idx) => {
      const segUrl = buildSegmentBookUrl(trainNumber, item.instruction);
      const segmentRoute = formatSegmentRoute(
        item.instruction,
        stationNameMap,
        stationScheduleList,
        { depTime: item.departureTime, arrTime: item.arrivalTime },
      );
      const classTag = (
        (item.instruction || '').split(' - ')[2] ?? '3A'
      ).trim();
      const priceStr =
        item.approx_price != null && item.approx_price > 0
          ? `₹${Number(item.approx_price).toLocaleString('en-IN')}`
          : '';
      const availStr = item.availability?.trim() || '';

      return renderSeatTicketCardHtml({
        ticketIndex: idx + 1,
        classTag,
        segmentRoute,
        availStr,
        priceStr,
        bookUrl: segUrl,
      });
    })
    .join('');

  return renderSeatsFoundEmailHtml({
    cardRowsHtml: cardsHtml,
    trainLabel,
    routeDisplay,
    journeyDateReadable,
    chartPreparationText,
    unsubscribeUrl,
    chartVacancyUrl,
  });
}
