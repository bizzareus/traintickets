import { Test } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { FlightApiSessionService } from './flight-api-session.service';
import { FlightTokenWebhookController } from './flight-token-webhook.controller';

describe('FlightTokenWebhookController', () => {
  const sessions = {
    authorize: jest.fn(),
    storeToken: jest.fn(),
  };
  let controller: FlightTokenWebhookController;

  beforeEach(async () => {
    jest.resetAllMocks();
    sessions.storeToken.mockResolvedValue({
      present: true,
      length: 42,
      updatedAt: '2026-12-26T18:00:00.000Z',
    });
    const module = await Test.createTestingModule({
      controllers: [FlightTokenWebhookController],
      providers: [{ provide: FlightApiSessionService, useValue: sessions }],
    }).compile();
    controller = module.get(FlightTokenWebhookController);
  });

  it('rejects unauthorized callers before storing the token', async () => {
    sessions.authorize.mockImplementation(() => {
      throw new UnauthorizedException('Unauthorized');
    });

    await expect(
      controller.storeToken({ token: 'secret-jwt' }, 'bad'),
    ).rejects.toThrow(UnauthorizedException);
    expect(sessions.storeToken).not.toHaveBeenCalled();
  });

  it('returns presence, length, and updated time only', async () => {
    const result = await controller.storeToken(
      { token: 'secret-jwt', expiresAt: '2027-01-01T00:00:00.000Z' },
      'webhook-secret',
    );

    expect(sessions.authorize).toHaveBeenCalledWith(
      'webhook-secret',
      undefined,
    );
    expect(sessions.storeToken).toHaveBeenCalledWith(
      'secret-jwt',
      '2027-01-01T00:00:00.000Z',
    );
    expect(result).toEqual({
      present: true,
      length: 42,
      updatedAt: '2026-12-26T18:00:00.000Z',
    });
    expect(JSON.stringify(result)).not.toContain('secret-jwt');
  });
});
