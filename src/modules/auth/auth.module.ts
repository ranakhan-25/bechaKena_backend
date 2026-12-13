import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { JwtStrategy } from './jwt.strategy';

/**
 * Auth foundation: JWT verification for every request.
 * OTP login/registration, refresh-token rotation and admin 2FA
 * controllers/services are added here with the auth feature.
 */
@Module({
  imports: [PassportModule, JwtModule.register({})],
  providers: [JwtStrategy],
  exports: [JwtModule],
})
export class AuthModule {}
