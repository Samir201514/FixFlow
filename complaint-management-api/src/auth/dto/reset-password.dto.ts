import { IsString, Length, Matches, MaxLength } from 'class-validator';
import { MatchProperty } from '../../common/validators/match-property.validator.js';

export class ResetPasswordDto {
  @IsString()
  @Length(64, 64)
  @Matches(/^[a-f0-9]{64}$/i, {
    message: 'Invalid password reset token',
  })
  resetToken: string;

  @IsString()
  @MaxLength(200)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/, {
    message:
      'Password must be at least 8 characters and contain uppercase, lowercase, number, and special character',
  })
  newPassword: string;

  @IsString()
  @MaxLength(200)
  @MatchProperty('newPassword', {
    message: 'Confirm password must match the new password',
  })
  confirmNewPassword: string;
}
