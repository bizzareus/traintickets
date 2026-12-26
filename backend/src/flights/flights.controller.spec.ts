import { Test } from '@nestjs/testing';
import { FlightLeadsService } from './flight-leads.service';
import { FlightsController } from './flights.controller';
import { FlightsService } from './flights.service';

describe('FlightsController', () => {
  const cheapest = jest.fn();
  const create = jest.fn();
  let controller: FlightsController;

  beforeEach(async () => {
    cheapest.mockReset().mockResolvedValue({ offer: null });
    create.mockReset().mockResolvedValue({ ok: true, id: 'lead-1' });
    const module = await Test.createTestingModule({
      controllers: [FlightsController],
      providers: [
        { provide: FlightsService, useValue: { cheapest } },
        { provide: FlightLeadsService, useValue: { create } },
      ],
    }).compile();
    controller = module.get(FlightsController);
  });

  it('forwards station codes and the search date', async () => {
    await controller.cheapest({
      from: 'NDLS',
      to: 'MMCT',
      date: '2026-12-30',
    });
    expect(cheapest).toHaveBeenCalledWith('NDLS', 'MMCT', '2026-12-30');
  });

  it('forwards a flight callback lead', async () => {
    const body = {
      mobile: '9876543210',
      originAirportIata: 'DEL',
      destinationAirportIata: 'BOM',
      travelDate: '2026-12-30',
      quotedFare: 8457,
      airline: 'IndiGo',
      flightNumbers: ['6E2589'],
    };
    await expect(controller.createLead(body)).resolves.toEqual({
      ok: true,
      id: 'lead-1',
    });
    expect(create).toHaveBeenCalledWith(body);
  });
});
