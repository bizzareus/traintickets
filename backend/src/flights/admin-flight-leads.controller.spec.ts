import { UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import { AdminFlightLeadsController } from './admin-flight-leads.controller';
import { FlightLeadsService } from './flight-leads.service';

jest.mock('../common/admin-auth', () => ({
  ADMIN_PASSWORD_HEADER: 'x-admin-password',
  assertAdminAuth: jest.fn(({ headerPw }: { headerPw?: string }) => {
    if (headerPw !== 'secret-pw') {
      throw new UnauthorizedException('Admin auth required');
    }
  }),
}));

describe('AdminFlightLeadsController', () => {
  const list = jest.fn();
  let controller: AdminFlightLeadsController;
  const req = {} as Request;

  beforeEach(async () => {
    list.mockReset().mockResolvedValue({ leads: [] });
    const module = await Test.createTestingModule({
      controllers: [AdminFlightLeadsController],
      providers: [{ provide: FlightLeadsService, useValue: { list } }],
    }).compile();
    controller = module.get(AdminFlightLeadsController);
  });

  it('rejects unauthenticated list requests', () => {
    expect(() => controller.list(undefined, req)).toThrow(
      UnauthorizedException,
    );
    expect(list).not.toHaveBeenCalled();
  });

  it('lists leads after admin auth', async () => {
    await expect(controller.list('secret-pw', req)).resolves.toEqual({
      leads: [],
    });
    expect(list).toHaveBeenCalledTimes(1);
  });
});
