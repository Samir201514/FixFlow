import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly configService: ConfigService) {}

  async sendPasswordResetOtp(email: string, otp: string): Promise<void> {
    await this.sendOtp(
      email,
      otp,
      'password reset',
      'FixFlow Password Reset OTP',
      'FixFlow Password Reset',
      'Use the following OTP to reset your password:',
    );
  }

  async sendAccountReactivationOtp(
    email: string,
    otp: string,
  ): Promise<void> {
    await this.sendOtp(
      email,
      otp,
      'account reactivation',
      'FixFlow Account Reactivation OTP',
      'FixFlow Account Reactivation',
      'Use the following OTP to reactivate your account:',
    );
  }

  private async sendOtp(
    email: string,
    otp: string,
    purpose: string,
    subject: string,
    heading: string,
    instructions: string,
  ): Promise<void> {
    const transporter = nodemailer.createTransport({
      host: this.configService.getOrThrow<string>('SMTP_HOST'),
      port: this.configService.getOrThrow<number>('SMTP_PORT'),
      secure: this.configService.getOrThrow<boolean>('SMTP_SECURE'),
      auth: {
        user: this.configService.getOrThrow<string>('SMTP_USER'),
        pass: this.configService.getOrThrow<string>('SMTP_PASSWORD'),
      },
    });

    try {
      await transporter.sendMail({
        from: this.configService.getOrThrow<string>('SMTP_FROM'),
        to: email,
        subject,
        text: [
          `Your FixFlow ${purpose} OTP is: ${otp}`,
          '',
          'This OTP expires in 5 minutes.',
          `If you did not request ${purpose}, you can ignore this email.`,
          'Do not share this OTP with anyone.',
        ].join('\n'),
        html: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6;">
            <h2>${heading}</h2>
            <p>${instructions}</p>
            <h1 style="letter-spacing: 6px;">${otp}</h1>
            <p>This OTP expires in <strong>5 minutes</strong>.</p>
            <p>If you did not request this, ignore this email.</p>
            <p>Do not share this OTP with anyone.</p>
          </div>
        `,
      });
    } catch (error) {
      this.logger.error(`Failed to send ${purpose} email`, error);
      throw new InternalServerErrorException(
        `Unable to send ${purpose} email`,
      );
    } finally {
      transporter.close();
    }
  }
}
