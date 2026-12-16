import { describe, expect, it, jest } from "@jest/globals";
jest.mock("@nestjs/common", () => ({
  BadRequestException: class extends Error {},
  Injectable: () => (target: unknown) => target,
}));
jest.mock("@nestjs/config", () => ({ ConfigService: class {} }));
jest.mock("@nestjs/sequelize", () => ({
  InjectModel: () => () => undefined,
}));
jest.mock("../../database/models/site-setting.model", () => ({
  SiteSetting: class {},
}));
jest.mock("../../database/models/role.model", () => ({
  RoleRecord: class {},
}));
jest.mock("../../common/utils/upload", () => ({
  assertImageSizes: jest.fn(),
  uploadedFileUrl: jest.fn(() => "http://localhost/uploads/x.jpg"),
}));
jest.mock("../access/access.service", () => ({ AccessService: class {} }));

import { SiteSettingsService } from "./site-settings.service";

/**
 * Per-audience CMS (user, 2026-12-14): guest is the fallback
 * default; role variants override per item only.
 */
describe("SiteSettingsService audience", () => {
  const rows = new Map<string, never>();
  const model = {
    findOne: jest.fn(async ({ where }: { where: { key: string } }) =>
      rows.get(where.key) ?? null,
    ),
    findOrCreate: jest.fn(
      async ({ where }: { where: { key: string } }) => {
        if (!rows.has(where.key)) {
          const row = {
            key: where.key,
            value: null as unknown,
            update: jest.fn(async (patch: { value: unknown }) => {
              row.value = patch.value;
            }),
            get: () => null,
          };
          rows.set(where.key, row as never);
        }
        return [rows.get(where.key)];
      },
    ),
  };
  const roleModel = {
    findOne: jest.fn(async ({ where }: { where: { key: string } }) =>
      where.key === "dynamic-role" ? { key: where.key } : null,
    ),
  };
  const service = new SiteSettingsService(
    model as never,
    roleModel as never,
    { audit: jest.fn(async () => undefined) } as never,
    { get: jest.fn() } as never,
  );
  const admin = { id: "admin-1", role: "ADMIN" } as never;

  it("maps session roles to audiences, guest/admin to guest", () => {
    expect(service.audienceForRole("CUSTOMER")).toBe("customer");
    expect(service.audienceForRole("SHOPKEEPER")).toBe("business");
    expect(service.audienceForRole("EMPLOYEE")).toBe("employee");
    expect(service.audienceForRole("ADMIN")).toBe("guest");
    expect(service.audienceForRole(undefined)).toBe("guest");
    expect(service.audienceForRole("dynamic-role")).toBe("dynamic-role");
  });

  it("falls back role -> guest -> null, exactValue per audience", async () => {
    await service.save(admin, "landingHero", { title: "guest" }, "guest");
    const customerBefore = await service.get("landingHero", "customer");
    expect(customerBefore.value).toEqual({ title: "guest" });
    expect(customerBefore.exactValue).toBeNull();

    await service.save(admin, "landingHero", { title: "customer" }, "customer");
    expect((await service.get("landingHero", "customer")).value).toEqual({
      title: "customer",
    });
    expect((await service.get("landingHero", "business")).value).toEqual({
      title: "guest",
    });
    expect((await service.get("landingHero", "guest")).value).toEqual({
      title: "guest",
    });
    expect((await service.get("landingSlider", "customer")).value).toBeNull();
  });

  it("dynamic role audience: own variant, guest fallback, unknown rejected", async () => {
    // No variant saved yet -> guest fallback, exactValue null.
    const before = await service.get("landingHero", "dynamic-role", true);
    expect(before.value).toEqual({ title: "guest" });
    expect(before.exactValue).toBeNull();
    await service.save(admin, "landingHero", { title: "dynamic" }, "dynamic-role");
    expect((await service.get("landingHero", "dynamic-role", true)).value).toEqual({
      title: "dynamic",
    });
    // Unknown/deleted role: admin write/read rejected, public
    // rendering falls back to guest instead of breaking.
    await expect(
      service.save(admin, "landingHero", { title: "x" }, "no-such-role"),
    ).rejects.toThrow();
    await expect(service.get("landingHero", "no-such-role", true)).rejects.toThrow();
    expect((await service.get("landingHero", "no-such-role")).value).toEqual({
      title: "guest",
    });
    await expect(
      service.save(admin, "landingHero", { title: "x" }, "ADMIN"),
    ).rejects.toThrow();
  });

  it("reset clears only that audience variant", async () => {
    await service.reset(admin, "landingHero", "customer");
    expect((await service.get("landingHero", "customer")).value).toEqual({
      title: "guest",
    });
  });
});
