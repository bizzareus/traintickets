import { BadRequestException, Injectable } from '@nestjs/common';
import { extract10DigitIndianMobile } from '../common/validation.utils';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFlightLeadDto } from './create-flight-lead.dto';

const LEAD_LIST_LIMIT = 200;

export type FlightBookingLeadView = {
  id: string;
  mobile: string;
  originAirportIata: string;
  destinationAirportIata: string;
  travelDate: string;
  quotedFare: number;
  airline: string;
  flightNumbers: string[];
  createdAt: string;
};

function travelDateUtc(iso: string): Date | null {
  const date = new Date(`${iso}T00:00:00.000Z`);
  return date.toISOString().slice(0, 10) === iso ? date : null;
}

function toView(row: {
  id: string;
  mobile: string;
  originAirportIata: string;
  destinationAirportIata: string;
  travelDate: Date;
  quotedFare: number;
  airline: string;
  flightNumbers: string[];
  createdAt: Date;
}): FlightBookingLeadView {
  return {
    id: row.id,
    mobile: row.mobile,
    originAirportIata: row.originAirportIata,
    destinationAirportIata: row.destinationAirportIata,
    travelDate: row.travelDate.toISOString().slice(0, 10),
    quotedFare: row.quotedFare,
    airline: row.airline,
    flightNumbers: row.flightNumbers,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class FlightLeadsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateFlightLeadDto): Promise<{ ok: true; id: string }> {
    const mobile = extract10DigitIndianMobile(dto.mobile);
    if (!mobile) {
      throw new BadRequestException(
        'Enter a valid 10-digit Indian mobile number.',
      );
    }
    if (dto.originAirportIata === dto.destinationAirportIata) {
      throw new BadRequestException(
        'Origin and destination airports must differ.',
      );
    }
    const travelDate = travelDateUtc(dto.travelDate);
    if (!travelDate) {
      throw new BadRequestException('Enter a valid travel date.');
    }

    const lead = await this.prisma.flightBookingLead.create({
      data: {
        mobile,
        originAirportIata: dto.originAirportIata,
        destinationAirportIata: dto.destinationAirportIata,
        travelDate,
        quotedFare: dto.quotedFare,
        airline: dto.airline,
        flightNumbers: dto.flightNumbers,
      },
      select: { id: true },
    });
    return { ok: true, id: lead.id };
  }

  async list(): Promise<{ leads: FlightBookingLeadView[] }> {
    const rows = await this.prisma.flightBookingLead.findMany({
      orderBy: { createdAt: 'desc' },
      take: LEAD_LIST_LIMIT,
    });
    return { leads: rows.map(toView) };
  }
}
