import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CheapestFlightQueryDto } from './cheapest-flight.dto';
import { CreateFlightLeadDto } from './create-flight-lead.dto';
import { FlightLeadsService } from './flight-leads.service';
import { FlightsService } from './flights.service';

@Controller('api/flights')
export class FlightsController {
  constructor(
    private readonly flights: FlightsService,
    private readonly leads: FlightLeadsService,
  ) {}

  @Get('cheapest')
  cheapest(@Query() query: CheapestFlightQueryDto) {
    return this.flights.cheapest(query.from, query.to, query.date);
  }

  @Post('leads')
  @Throttle({ global: { limit: 10, ttl: 60_000 } })
  createLead(@Body() body: CreateFlightLeadDto) {
    return this.leads.create(body);
  }
}
