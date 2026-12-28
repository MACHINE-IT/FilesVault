import { Module } from '@nestjs/common';
import { ConsoleMailProvider, MailProvider } from './mail.provider.js';
import { MailService } from './mail.service.js';

@Module({
  providers: [{ provide: MailProvider, useClass: ConsoleMailProvider }, MailService],
  exports: [MailService],
})
export class MailModule {}
