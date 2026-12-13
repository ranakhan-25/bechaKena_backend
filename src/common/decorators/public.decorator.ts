import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'is_public';

/** Mark a route as public (no JWT required), e.g. health check, OTP request. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
