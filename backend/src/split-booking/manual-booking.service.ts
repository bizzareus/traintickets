import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SplitTicketBooking } from '@prisma/client';
import { NotificationService } from '../notification/notification.service';
import { escapeHtml } from '../notification/notification.helpers';
import { PrismaService } from '../prisma/prisma.service';
import { manualBookingMessage } from './split-booking.helpers';

@Injectable()
export class ManualBookingService {
  constructor(
    private readonly config: ConfigService,
    private readonly notifications: NotificationService,
    private readonly prisma: PrismaService,
  ) {}

  async notify(booking: SplitTicketBooking): Promise<{ emailSent: boolean }> {
    if (booking.bookingMode !== 'MANUAL' || booking.paymentStatus !== 'PAID') {
      throw new Error('Manual notifications require a paid manual booking');
    }
    if (booking.manualEmailSentAt) return { emailSent: true };

    const text = manualBookingMessage(booking);
    const emailSent = await this.notifications
      .sendEmail(
        this.config.get<string>('SPLIT_BOOKING_ADMIN_EMAIL') ||
          'me@kartikarora.in',
        `[Manual Booking] ${booking.bookingRef} — Train ${booking.trainNumber}`,
        `<h1>Manual train booking request</h1><pre>${escapeHtml(text)}</pre>`,
        { skipFailureReport: true },
      )
      .catch(() => false);
    if (emailSent) {
      await this.prisma.splitTicketBooking.update({
        where: { id: booking.id },
        data: { manualEmailSentAt: new Date() },
      });
    }
    return { emailSent };
  }
}
