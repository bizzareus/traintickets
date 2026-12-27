import {
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class FlightTokenWebhookDto {
  @IsString()
  @MinLength(1)
  @MaxLength(16_384)
  token!: string;

  @IsOptional()
  @IsISO8601()
  expiresAt?: string;
}
