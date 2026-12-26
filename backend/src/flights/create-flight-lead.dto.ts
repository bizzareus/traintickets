import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const iata = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateFlightLeadDto {
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  mobile!: string;

  @Transform(iata)
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  originAirportIata!: string;

  @Transform(iata)
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  destinationAirportIata!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  travelDate!: string;

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quotedFare!: number;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  airline!: string;

  @Transform(({ value }: { value: unknown }): unknown =>
    Array.isArray(value)
      ? value.map((item: unknown) =>
          typeof item === 'string' ? item.trim() : item,
        )
      : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(16, { each: true })
  flightNumbers!: string[];
}
