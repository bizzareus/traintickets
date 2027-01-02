import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { normalizeEmailInput } from '../common/validation.utils';

export class AdmitSearchDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  searchRequestId?: string;

  @IsString()
  @MaxLength(10)
  trainNumber!: string;

  @IsString()
  @MaxLength(10)
  from!: string;

  @IsString()
  @MaxLength(10)
  to!: string;

  @IsString()
  @MaxLength(12)
  date!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(9)
  @IsString({ each: true })
  classes?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(4)
  quota?: string;

  /** Cached-preview path: the result is shown immediately, so settle now. */
  @IsOptional()
  @IsBoolean()
  markCompleted?: boolean;
}

export class CreatePurchaseDto {
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeEmailInput(value) : value,
  )
  @IsEmail()
  @MaxLength(255)
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  contactMobile?: string;

  /** Browser PostHog id, so checkout bills the variant the paywall showed. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  posthogDistinctId?: string;

  /** Anonymous id from before login, for flag continuity. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  posthogAnonDistinctId?: string;

  /** Paywall exit-offer 20% discount; final amount is always computed server-side. */
  @IsOptional()
  @IsBoolean()
  exitDiscount?: boolean;
}

/** Unverified email or mobile sign-in for the credits wallet. */
export class ContactSignInDto {
  @IsString()
  @MaxLength(255)
  contact!: string;
}

export class MuzoboxCallbackDto {
  @IsString()
  @MaxLength(128)
  paymentId!: string;

  @IsString()
  @MaxLength(64)
  referenceId!: string;
}

export class AdminGrantCreditsDto {
  @IsInt()
  @Min(1)
  @Max(10_000)
  credits!: number;
}
