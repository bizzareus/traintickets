import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { FlightLeadsService } from './flight-leads.service';

describe('FlightLeadsService', () => {
  const create = jest.fn();
  const findMany = jest.fn();
  let service: FlightLeadsService;

  const valid = {
    mobile: '9876543210',
    originAirportIata: 'DEL',
    destinationAirportIata: 'BOM',
    travelDate: '2026-12-30',
    quotedFare: 8457,
    airline: 'IndiGo',
    flightNumbers: ['6E2589'],
  };

  beforeEach(async () => {
    create.mockReset().mockResolvedValue({ id: 'lead-1' });
    findMany.mockReset().mockResolvedValue([]);
    const module = await Test.createTestingModule({
      providers: [
        FlightLeadsService,
        {
          provide: PrismaService,
          useValue: { flightBookingLead: { create, findMany } },
        },
      ],
    }).compile();
    service = module.get(FlightLeadsService);
  });

  it('rejects an invalid mobile and does not store a lead', async () => {
    await expect(
      service.create({ ...valid, mobile: '12345' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });

  it('stores a normalized mobile with the quoted route', async () => {
    await expect(
      service.create({ ...valid, mobile: '+91 98765 43210' }),
    ).resolves.toEqual({ ok: true, id: 'lead-1' });
    expect(create).toHaveBeenCalledWith({
      data: {
        mobile: '9876543210',
        originAirportIata: 'DEL',
        destinationAirportIata: 'BOM',
        travelDate: new Date('2026-12-30T00:00:00.000Z'),
        quotedFare: 8457,
        airline: 'IndiGo',
        flightNumbers: ['6E2589'],
      },
      select: { id: true },
    });
  });

  it('lists newest leads first', async () => {
    findMany.mockResolvedValueOnce([
      {
        id: 'lead-1',
        mobile: '9876543210',
        originAirportIata: 'DEL',
        destinationAirportIata: 'BOM',
        travelDate: new Date('2026-12-30T00:00:00.000Z'),
        quotedFare: 8457,
        airline: 'IndiGo',
        flightNumbers: ['6E2589'],
        createdAt: new Date('2026-12-26T12:00:00.000Z'),
      },
    ]);
    await expect(service.list()).resolves.toEqual({
      leads: [
        {
          id: 'lead-1',
          mobile: '9876543210',
          originAirportIata: 'DEL',
          destinationAirportIata: 'BOM',
          travelDate: '2026-12-30',
          quotedFare: 8457,
          airline: 'IndiGo',
          flightNumbers: ['6E2589'],
          createdAt: '2026-12-26T12:00:00.000Z',
        },
      ],
    });
    expect(findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  });
});
