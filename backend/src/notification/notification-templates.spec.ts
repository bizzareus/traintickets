import { normalizeE164Mobile } from './notification.helpers';
import {
  renderSeatsFoundEmailHtml,
  renderSeatTicketCardHtml,
  renderNoTicketLegCardHtml,
  renderChartPreparedNoDestinationEmailHtml,
} from './templates/notification-email.templates';
import { renderAdminMonitoringEmailHtml } from './templates';

describe('Notification Templates & Helpers', () => {
  describe('normalizeE164Mobile', () => {
    it('formats 10-digit Indian numbers with 91 prefix', () => {
      expect(normalizeE164Mobile('9999224767')).toBe('919999224767');
      expect(normalizeE164Mobile('+91 9999224767')).toBe('919999224767');
    });

    it('trims leading zeroes and attaches 91 prefix', () => {
      expect(normalizeE164Mobile('09712640278')).toBe('919712640278');
      expect(normalizeE164Mobile('009712640278')).toBe('919712640278');
      expect(normalizeE164Mobile('+91 09712640278')).toBe('919712640278');
      expect(normalizeE164Mobile('00919712640278')).toBe('919712640278');
    });

    it('preserves country code if already present', () => {
      expect(normalizeE164Mobile('919999224767')).toBe('919999224767');
    });
  });

  describe('renderSeatsFoundEmailHtml', () => {
    it('renders email HTML containing train label and fare without Book quickly line', () => {
      const html = renderSeatsFoundEmailHtml({
        cardRowsHtml: '<tr><td>Ticket 1</td></tr>',
        totalPrice: 450,
        trainLabel: '11408 LJN PUNE EXP',
        routeDisplay: 'CNB → PUNE',
        journeyDateReadable: 'Thu, 13th August',
      });

      expect(html).toContain('11408 LJN PUNE EXP');
      expect(html).toContain('CNB → PUNE');
      expect(html).toContain('450');
      expect(html).not.toContain('Book quickly — seats can sell out fast.');
    });

    it('renders the train layout link when provided', () => {
      const html = renderSeatsFoundEmailHtml({
        cardRowsHtml: '<tr><td>Ticket 1</td></tr>',
        trainLabel: '12015 AJMER SHATABDI',
        routeDisplay: 'NDLS → AII',
        journeyDateReadable: 'Sun, 3rd January',
        chartVacancyUrl:
          'https://lastberth.com/chart-vacancy?trainNo=12015&date=2027-01-03&from=NDLS',
      });
      expect(html).toContain('View train layout');
      expect(html).toContain(
        'https://lastberth.com/chart-vacancy?trainNo=12015&amp;date=2027-01-03&amp;from=NDLS',
      );
    });

    it('renders partial journey notice when provided', () => {
      const notice =
        'You can purchase multiple tickets and for journey ticket not available you can buy it on board from TTE based on realtime availability in the train';
      const html = renderSeatsFoundEmailHtml({
        cardRowsHtml: '<tr><td>Ticket 1</td></tr>',
        totalPrice: 450,
        trainLabel: '11408 LJN PUNE EXP',
        routeDisplay: 'CNB → PUNE',
        journeyDateReadable: 'Thu, 13th August',
        partialJourneyNotice: notice,
      });

      expect(html).toContain(notice);
    });

    it('places the fare on the same row as Book, to the right', () => {
      const html = renderSeatTicketCardHtml({
        ticketIndex: 1,
        classTag: '3A',
        segmentRoute:
          'INDB - Indore Jn Bg (23:30) → SHRN - S Hirdaramnagar (03:30)',
        availStr: 'AVL 1',
        priceStr: '₹565',
        bookUrl: 'https://lastberth.com/book',
      });

      expect(html).not.toContain('Departure:');
      expect(html).toContain('>Book</a>');
      expect(html.indexOf('>Book</a>')).toBeLessThan(html.indexOf('₹565'));
      expect(html).toContain('text-align:right');
    });

    it('puts the next chart time on its own line', () => {
      const html = renderNoTicketLegCardHtml({
        segmentDisplay: 'SHRN - S Hirdaramnagar (03:35) → SGO - Saugor (07:35)',
        chartLabel:
          'Chart released for S Hirdaramnagar (Sat, Jan 2, 5:08 PM)\nNext chart prepares at Sun, Jan 3, 3:20 AM',
        chartReleased: true,
        actionButtonHtml: '<a href="#">Check Alternate Class Tickets</a>',
      });

      expect(html).toContain(
        'Chart released for S Hirdaramnagar (Sat, Jan 2, 5:08 PM)<br>Next chart prepares at Sun, Jan 3, 3:20 AM',
      );
      expect(html).not.toContain('Departure:');
    });

    it('renders the phone-call notice when provided', () => {
      const notice =
        'You will get a call from +918064276144 at 3 Apr 2026, 7:30 PM IST.';
      const html = renderSeatsFoundEmailHtml({
        cardRowsHtml: '<tr><td>Ticket 1</td></tr>',
        totalPrice: 450,
        trainLabel: '11408 LJN PUNE EXP',
        routeDisplay: 'CNB → PUNE',
        journeyDateReadable: 'Thu, 13th August',
        phoneCallNotice: notice,
      });

      expect(html).toContain(notice);
    });
  });

  describe('renderChartPreparedNoDestinationEmailHtml', () => {
    it('renders the train label, date, chart preparation text and a check-tickets CTA', () => {
      const html = renderChartPreparedNoDestinationEmailHtml({
        trainNumber: '12310',
        trainName: 'RJPB TEJAS RAJ',
        formattedDateTime: '5th Sep, 04:30 PM',
        checkTicketsUrl: 'https://lastberth.com/s/abc123',
        chartVacancyUrl:
          'https://lastberth.com/chart-vacancy?trainNo=12310&date=2026-09-05&from=NDLS',
      });
      expect(html).toContain(
        'The chart has been prepared for train 12310 RJPB TEJAS RAJ at 5th Sep, 04:30 PM',
      );
      expect(html).toContain('Check for available tickets on');
      expect(html).toContain('https://lastberth.com/s/abc123');
      expect(html).toContain('View train layout');
      expect(html).toContain(
        'https://lastberth.com/chart-vacancy?trainNo=12310&amp;date=2026-09-05&amp;from=NDLS',
      );
      expect(html).not.toContain('Unsubscribe');
    });

    it('renders the unsubscribe link when provided', () => {
      const html = renderChartPreparedNoDestinationEmailHtml({
        trainNumber: '12310',
        trainName: null,
        formattedDateTime: '5th Sep, 04:30 PM',
        checkTicketsUrl: 'https://lastberth.com/s/abc',
        unsubscribeUrl: 'https://lastberth.com/s/unsub',
      });
      expect(html).toContain('Unsubscribe');
      expect(html).toContain('https://lastberth.com/s/unsub');
    });

    it('escapes the check-tickets URL to prevent HTML injection', () => {
      const html = renderChartPreparedNoDestinationEmailHtml({
        trainNumber: '12310',
        trainName: null,
        formattedDateTime: '5th Sep, 04:30 PM',
        checkTicketsUrl: 'https://lastberth.com/s/" onerror="alert(1)',
      });
      expect(html).toContain('&quot;');
      expect(html).not.toContain('onerror="alert(1)');
    });
  });

  describe('renderAdminMonitoringEmailHtml', () => {
    const baseParams = {
      journeyRequestId: 'jid-1',
      taskCount: 2,
      trainNumber: '20111',
      trainName: 'VANDE BHARAT EXP',
      fromStationCode: 'NDLS',
      toStationCode: 'BSB',
      journeyDate: '2026-09-16',
      classCode: 'CC',
    };

    it('shows payment details when the request was paid', () => {
      const html = renderAdminMonitoringEmailHtml({
        ...baseParams,
        payment: {
          ref: 'pay-ref-1',
          status: 'PAID',
          amount: 5,
          currency: 'INR',
          razorpayPaymentId: 'pay_RZP123',
          razorpayOrderId: 'order_RZP123',
          paidAt: '2026-09-15T10:00:00.000Z',
        },
      });
      expect(html).toContain('Paid');
      expect(html).toContain('pay-ref-1');
      expect(html).toContain('pay_RZP123');
      expect(html).toContain('order_RZP123');
    });

    it('marks the request as free when no payment is linked', () => {
      const html = renderAdminMonitoringEmailHtml({
        ...baseParams,
        payment: null,
      });
      expect(html).toContain('free request');
      expect(html).not.toContain('Razorpay payment ID');
    });
  });
});
