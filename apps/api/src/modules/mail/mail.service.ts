import { Injectable } from '@nestjs/common';
import { MailProvider } from './mail.provider.js';

interface Recipient {
  name: string;
  email: string;
}

/** Wording of every email the app sends. Keep them short, plain and free of anything secret except the link itself. */
@Injectable()
export class MailService {
  constructor(private readonly provider: MailProvider) {}

  sendVerification(to: Recipient, url: string): Promise<void> {
    return this.provider.send({
      to: to.email,
      subject: 'Confirm your email for FilesVault',
      text: `Hi ${to.name},\n\nConfirm your email address to finish creating your FilesVault account:\n\n${url}\n\nThe link works for 1 hour. If you did not sign up, you can ignore this email.`,
    });
  }

  sendPasswordReset(to: Recipient, url: string): Promise<void> {
    return this.provider.send({
      to: to.email,
      subject: 'Reset your FilesVault password',
      text: `Hi ${to.name},\n\nUse this link to choose a new password:\n\n${url}\n\nThe link works for 1 hour. If you did not ask for this, ignore this email: your password has not changed.`,
    });
  }

  sendPasswordChanged(to: Recipient): Promise<void> {
    return this.provider.send({
      to: to.email,
      subject: 'Your FilesVault password was changed',
      text: `Hi ${to.name},\n\nYour FilesVault password was just changed and you were signed out everywhere else. If this was not you, reset your password right away.`,
    });
  }

  /** Someone tried to sign up with an address that already has an account. Only the owner hears about it. */
  sendSignUpAttempt(to: Recipient): Promise<void> {
    return this.provider.send({
      to: to.email,
      subject: 'Someone tried to create a FilesVault account with your email',
      text: `Hi ${to.name},\n\nSomeone tried to sign up with this email address, but you already have an account. If it was you, just sign in or reset your password. If not, you can ignore this email.`,
    });
  }
}
