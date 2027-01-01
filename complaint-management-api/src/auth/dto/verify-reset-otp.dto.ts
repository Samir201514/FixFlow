import { IsEmail, IsString, Length, Matches } from 'class-validator';

export class VerifyResetOtpDto {
  @IsEmail()
  email: string;

  @IsString()
  @Length(5, 5)
  @Matches(/^\d{5}$/, {
    message: 'OTP must contain exactly 5 digits',
  })
  otp: string;
}
