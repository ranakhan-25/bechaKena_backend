import { Body, Controller, Get, Patch, Post, Query, Req, Res, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { unlink } from "fs/promises";
import { Role } from "../../common/constants/roles";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import type { Env } from "../../config/env.schema";
import { AuthService, type UploadedFiles as RegisterFiles } from "./auth.service";
import { ForgotPasswordDto, LoginDto, RegisterDto, ResetPasswordDto, SendOtpDto, VerifyOtpDto } from "./dto/auth.dto";
import { GoogleService } from "./google.service";
import { assertFileSizes, registerUploadOptions } from "./upload.config";

const AUTH_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly google: GoogleService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Public() @Throttle(AUTH_THROTTLE)
  @Post("register") @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Register (customer/business/employee/admin); sets httpOnly cookies, employee gets OTP-pending" })
  @UseInterceptors(FileFieldsInterceptor([
    { name: "image", maxCount: 1 }, { name: "businessImages", maxCount: 10 }, { name: "businessImage", maxCount: 1 }, { name: "businessVideo", maxCount: 1 },
  ], registerUploadOptions))
  async register(@Body() dto: RegisterDto, @UploadedFiles() files: RegisterFiles, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      assertFileSizes(files ?? {});
      return await this.auth.register(dto, files ?? {}, res, req);
    } catch (e) {
      for (const list of Object.values(files ?? {})) for (const f of list ?? []) await unlink(f.path).catch(() => undefined);
      throw e;
    }
  }

  @Public() @Throttle(AUTH_THROTTLE) @Post("login")
  @ApiOperation({ summary: "Login with email/phone + password + role; httpOnly cookies" })
  login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.login(dto, res, req);
  }

  @Public() @Throttle(AUTH_THROTTLE) @Post("otp/send")
  @ApiOperation({ summary: "Send OTP (login / employee register resend)" })
  sendOtp(@Body() dto: SendOtpDto) { return this.auth.sendOtp(dto); }

  @Public() @Throttle(AUTH_THROTTLE) @Post("otp/verify")
  @ApiOperation({ summary: "Verify OTP (login sets cookies; employee register -> approval pending)" })
  verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.verifyOtp(dto, res, req);
  }

  @Public() @Throttle(AUTH_THROTTLE) @Post("forgot-password")
  forgot(@Body() dto: ForgotPasswordDto) { return this.auth.forgotPassword(dto); }

  @Public() @Throttle(AUTH_THROTTLE) @Post("reset-password")
  reset(@Body() dto: ResetPasswordDto) { return this.auth.resetPassword(dto); }

  @Get("preferences") @ApiCookieAuth()
  @ApiOperation({ summary: "Own UI preferences (font/size/accent)" })
  preferences(@CurrentUser() user: AuthenticatedUser) { return this.auth.preferences(user.id); }

  @Patch("preferences") @ApiCookieAuth()
  @ApiOperation({ summary: "Save own UI preferences (never site CMS)" })
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { font?: string; fontSize?: string; accent?: string },
  ) { return this.auth.updatePreferences(user.id, body ?? {}); }

  @Get("me") @ApiCookieAuth()
  @ApiOperation({ summary: "Current session user from httpOnly cookie" })
  me(@CurrentUser() user: AuthenticatedUser) { return this.auth.me(user.id); }

  @Public() @Throttle(AUTH_THROTTLE) @Post("refresh")
  @ApiOperation({ summary: "Rotate refresh cookie, issue new access cookie" })
  refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) { return this.auth.refresh(req, res); }

  @Public() @Post("logout")
  @ApiOperation({ summary: "Revoke refresh token and clear cookies" })
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) { return this.auth.logout(req, res); }

  @Public() @Get("google")
  @ApiOperation({ summary: "Start Google OAuth (role from register page)" })
  async googleStart(@Query("role") role: string | undefined, @Res() res: Response) {
    const parsed = Object.values(Role).includes(role as Role) ? (role as Role) : Role.CUSTOMER;
    try {
      res.redirect(await this.google.authUrl(parsed));
    } catch {
      const front = this.config.get("FRONTEND_URL", { infer: true }).replace(/\/$/, "");
      res.redirect(`${front}/login?error=google_not_configured`);
    }
  }

  @Public() @Get("google/callback")
  @ApiOperation({ summary: "Google OAuth callback: sets httpOnly cookies, redirects to frontend" })
  async googleCallback(@Query("code") code: string, @Query("state") state: string, @Req() req: Request, @Res() res: Response) {
    const front = this.config.get("FRONTEND_URL", { infer: true }).replace(/\/$/, "");
    try {
      const { role, profile } = await this.google.handleCallback(code, state);
      await this.auth.googleLogin(profile, role, res, req);
      res.redirect(`${front}/dashboard`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Google লগইন ব্যর্থ হয়েছে";
      res.redirect(`${front}/login?error=${encodeURIComponent(msg)}`);
    }
  }
}
