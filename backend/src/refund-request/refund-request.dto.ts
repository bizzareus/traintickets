import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateRefundRequestDto {
  @IsOptional()
  @IsIn(['CHART_ALERT', 'SEARCH_CREDITS'])
  kind?: 'CHART_ALERT' | 'SEARCH_CREDITS';

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4,6}$/)
  trainNumber?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  journeyDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  txnId?: string;
}
