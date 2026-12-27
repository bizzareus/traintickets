import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ChartAlertPaymentsController } from './chart-alert-payments.controller';
import { ChartAlertPaymentsService } from './chart-alert-payments.service';
import { ChartAlertPhoneCallGate } from '../availability/chart-alert-phone-call-gate';

describe('ChartAlertPaymentsController', () => {
  let controller: ChartAlertPaymentsController;
  let payments: Record<string, jest.Mock>;
  let phoneCallGate: { allowed: jest.Mock };

  beforeEach(async () => {
    payments = {
      createPaymentLink: jest.fn(),
      getStatus: jest.fn(),
      handleCallback: jest.fn(),
    };
    phoneCallGate = { allowed: jest.fn().mockResolvedValue(false) };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ChartAlertPaymentsController],
      providers: [
        { provide: ChartAlertPaymentsService, useValue: payments },
        { provide: ChartAlertPhoneCallGate, useValue: phoneCallGate },
      ],
    }).compile();
    controller = module.get(ChartAlertPaymentsController);
  });

  const validBody = {
    trainNumber: '12639',
    fromStationCode: 'MAS',
    toStationCode: 'SBC',
    journeyDate: '2026-10-01',
    classCode: '3A',
    email: 'a@example.com',
    trainStartDate: '2026-10-01',
    chartTimeLocal: '19:08',
    chartOneDayOffset: 0,
    chartTwoTimeLocal: '05:35',
    chartTwoDayOffset: 1,
  };

  it('creates a payment link for valid input', async () => {
    payments.createPaymentLink.mockResolvedValue({
      ref: 'ref-1',
      amount: 25,
      orderId: 'order-1',
      qrImageUrl: 'https://rzp.test/qr-1.png',
    });
    await expect(controller.create({ ...validBody })).resolves.toEqual({
      ref: 'ref-1',
      amount: 25,
      orderId: 'order-1',
      qrImageUrl: 'https://rzp.test/qr-1.png',
    });
    expect(payments.createPaymentLink).toHaveBeenCalledWith(
      expect.objectContaining({ ...validBody, phoneCallConsent: false }),
    );
  });

  it('rejects malformed or absent chart snapshots before calling payments', async () => {
    await expect(
      controller.create({ ...validBody, chartTimeLocal: undefined }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      controller.create({ ...validBody, chartTwoDayOffset: 0 }),
    ).rejects.toThrow(BadRequestException);
    expect(payments.createPaymentLink).not.toHaveBeenCalled();
  });

  it('rejects phone-call consent without a valid mobile when the rollout is on', async () => {
    phoneCallGate.allowed.mockResolvedValue(true);
    await expect(
      controller.create({ ...validBody, phoneCallConsent: true }),
    ).rejects.toThrow(BadRequestException);
    expect(payments.createPaymentLink).not.toHaveBeenCalled();
  });

  it('drops phone-call consent when the email rollout is off', async () => {
    payments.createPaymentLink.mockResolvedValue({
      ref: 'ref-1',
      amount: 25,
      orderId: 'order-1',
      qrImageUrl: 'https://rzp.test/qr-1.png',
    });
    await controller.create({ ...validBody, phoneCallConsent: true });
    expect(phoneCallGate.allowed).toHaveBeenCalledWith('a@example.com');
    expect(payments.createPaymentLink).toHaveBeenCalledWith(
      expect.objectContaining({ phoneCallConsent: false }),
    );
  });

  it('throws 400 for missing contact, bad date, and missing fields', async () => {
    await expect(
      controller.create({ ...validBody, email: undefined }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      controller.create({ ...validBody, journeyDate: '01-10-2026' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      controller.create({ ...validBody, trainNumber: ' ' }),
    ).rejects.toThrow(BadRequestException);
    expect(payments.createPaymentLink).not.toHaveBeenCalled();
  });

  it('maps proxy outages to 503', async () => {
    payments.createPaymentLink.mockRejectedValue(
      new ServiceUnavailableException('down'),
    );
    await expect(controller.create({ ...validBody })).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('requires a ref for status checks', async () => {
    await expect(controller.getStatus('  ')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('propagates callback failures so invalid signatures are rejected', async () => {
    payments.handleCallback.mockRejectedValue(new Error('poison'));
    await expect(
      controller.handleCallback({ rawBody: Buffer.alloc(0) } as never, 'sig'),
    ).rejects.toThrow('poison');
    expect(payments.handleCallback).toHaveBeenCalledWith(
      Buffer.alloc(0),
      'sig',
    );
  });
});
