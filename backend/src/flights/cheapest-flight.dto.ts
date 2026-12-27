import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength } from 'class-validator';

const stationCode = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class CheapestFlightQueryDto {
  @Transform(stationCode)
  @IsString()
  @MaxLength(10)
  @Matches(/^[A-Z]{2,5}$/)
  from!: string;

  @Transform(stationCode)
  @IsString()
  @MaxLength(10)
  @Matches(/^[A-Z]{2,5}$/)
  to!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;
}
