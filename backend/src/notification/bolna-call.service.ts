import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRetryingAxiosClient } from '../common/retrying-axios';
import {
  bolnaFromPhoneNumber,
  DEFAULT_BOLNA_AGENT_ID,
  toBolnaE164,
  type BolnaCallUserData,
} from './bolna-call.helpers';

const BOLNA_CALL_URL = 'https://api.bolna.ai/call';

export type BolnaCallResult = {
  queued: boolean;
  executionId?: string;
};

@Injectable()
export class BolnaCallService {
  private readonly logger = new Logger(BolnaCallService.name);
  private readonly http = createRetryingAxiosClient({
    retries: 0,
    retryPost: false,
    serviceName: 'bolna',
    timeoutMs: 15_000,
  });

  constructor(private readonly config: ConfigService) {}

  apiKey(): string {
    return (
      this.config.get<string>('BOLNA_API_KEY')?.trim() ||
      this.config.get<string>('CALL_API_KEY')?.trim() ||
      ''
    );
  }

  async placeCall(params: {
    recipientPhone: string;
    userData: BolnaCallUserData;
  }): Promise<BolnaCallResult> {
    const apiKey = this.apiKey();
    const recipient = toBolnaE164(params.recipientPhone);
    if (!apiKey || !recipient) return { queued: false };

    const agentId =
      this.config.get<string>('BOLNA_AGENT_ID')?.trim() ||
      DEFAULT_BOLNA_AGENT_ID;
    const fromPhone = bolnaFromPhoneNumber(
      this.config.get<string>('BOLNA_FROM_PHONE_NUMBER'),
    );

    try {
      const response = await this.http.post<{
        execution_id?: string;
        status?: string;
      }>(
        BOLNA_CALL_URL,
        {
          agent_id: agentId,
          recipient_phone_number: recipient,
          from_phone_number: fromPhone,
          user_data: params.userData,
          retry_config: {
            enabled: true,
            max_retries: 1,
            retry_on_statuses: ['no-answer', 'busy', 'failed'],
            retry_on_voicemail: false,
            retry_intervals_minutes: [15],
            prioritize_retries: true,
          },
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
        },
      );
      const executionId = response.data?.execution_id?.trim();
      if (!executionId) {
        this.logger.warn('Bolna call response missing execution_id');
        return { queued: false };
      }
      this.logger.log(`Bolna call queued execution_id=${executionId}`);
      return { queued: true, executionId };
    } catch (err) {
      this.logger.error(
        `Bolna call failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return { queued: false };
    }
  }
}
