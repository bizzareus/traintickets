import { Test } from '@nestjs/testing';
import { FlightsController } from './flights.controller';
import { FlightsService } from './flights.service';

describe('FlightsController', () => {
  const cheapest = jest.fn();
  let controller: FlightsController;

  beforeEach(async () => {
    cheapest.mockReset().mockResolvedValue({ offer: null });
    const module = await Test.createTestingModule({
      controllers: [FlightsController],
      providers: [{ provide: FlightsService, useValue: { cheapest } }],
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
});
