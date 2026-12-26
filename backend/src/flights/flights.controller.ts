import { Controller, Get, Query } from '@nestjs/common';
import { CheapestFlightQueryDto } from './cheapest-flight.dto';
import { FlightsService } from './flights.service';

@Controller('api/flights')
export class FlightsController {
  constructor(private readonly flights: FlightsService) {}

  @Get('cheapest')
  cheapest(@Query() query: CheapestFlightQueryDto) {
    return this.flights.cheapest(query.from, query.to, query.date);
  }
}
