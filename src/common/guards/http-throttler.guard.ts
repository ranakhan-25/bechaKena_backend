import { Injectable, type ExecutionContext } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";

/** Rate limiting is HTTP-only; socket handlers have gateway auth. */
@Injectable()
export class HttpThrottlerGuard extends ThrottlerGuard {
  canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return Promise.resolve(true);
    return super.canActivate(context);
  }
}
