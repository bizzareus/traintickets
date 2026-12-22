import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WhatsAppProvider,
  SendWhatsAppPayload,
} from './whatsapp-provider.interface';
import { Msg91Provider } from './msg91.provider';

@Injectable()
export class WhatsAppProviderFactory implements WhatsAppProvider {
  private static readonly NONE: WhatsAppProvider = {
    providerName: 'none',
    sendWhatsApp: () => Promise.resolve(false),
  };

  private readonly logger = new Logger(WhatsAppProviderFactory.name);
  private readonly provider: WhatsAppProvider;

  constructor(
    private readonly config: ConfigService,
    private readonly msg91Provider: Msg91Provider,
  ) {
    const activeProviderName = this.config
      .get<string>('WHATSAPP_PROVIDER')
      ?.trim()
      ?.toLowerCase();

    if (activeProviderName === 'none') {
      this.provider = WhatsAppProviderFactory.NONE;
      this.logger.log(
        'Active WhatsApp Provider Strategy: none (WhatsApp sending disabled)',
      );
    } else {
      this.provider = this.msg91Provider;
      this.logger.log('Active WhatsApp Provider Strategy: MSG91');
    }
  }

  get providerName(): string {
    return this.provider.providerName;
  }

  async sendWhatsApp(payload: SendWhatsAppPayload): Promise<boolean> {
    return this.provider.sendWhatsApp(payload);
  }
}
