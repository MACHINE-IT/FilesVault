import { Injectable, Logger } from '@nestjs/common';

export interface MailMessage {
  to: string;
  subject: string;
  /** Plain text. Links must be written out in full. */
  text: string;
}

/** The only way the app sends email. Resend plugs in here at the end of the project. */
export abstract class MailProvider {
  abstract send(message: MailMessage): Promise<void>;
}

/** Development only: prints the message in the API terminal so links can be opened without an email account. */
@Injectable()
export class ConsoleMailProvider extends MailProvider {
  private readonly logger = new Logger('Mail');

  send(message: MailMessage): Promise<void> {
    const line = '-'.repeat(60);
    this.logger.log(`\n${line}\nEMAIL (printed here, not sent: development only)\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n${line}`);
    return Promise.resolve();
  }
}
