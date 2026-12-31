import { toSignal } from "@angular/core/rxjs-interop";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { mock } from "jest-mock-extended";
import { BehaviorSubject, of, Subject } from "rxjs";

import { authGuard } from "@bitwarden/angular/auth/guards";
import { SecretService } from "@bitwarden/bit-sm";
import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { AuthService } from "@bitwarden/common/auth/abstractions/auth.service";
import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import { FeatureFlag, getFeatureFlagValue } from "@bitwarden/common/enums/feature-flag.enum";
import { ConfigService } from "@bitwarden/common/platform/abstractions/config/config.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { DESKTOP_PRODUCT_NAV } from "@bitwarden/desktop/app/layout/desktop-layout.component";

import { routes } from "../app-routing.module";

import { SecretListService } from "./secret-list.service";
import { SecretsManagerComponent } from "./secrets-manager.component";
import { productNavFactory, secretsManagerNav } from "./secrets-manager.nav";

function organization(name = "Org") {
  return Object.assign(Object.create(Organization.prototype) as Organization, {
    id: name.toLowerCase(),
    name,
    enabled: true,
    useSecretsManager: true,
    accessSecretsManager: true,
  });
}

describe("licensed desktop Secrets Manager", () => {
  let account: BehaviorSubject<{ id: string } | null>;
  let status: BehaviorSubject<AuthenticationStatus>;
  let flag: BehaviorSubject<boolean>;
  let orgs: BehaviorSubject<Organization[]>;
  const nextAccount = new Subject<Organization[]>();
  const organizations$ = jest.fn();
  const getFeatureFlag$ = jest.fn();

  const navigation = () =>
    TestBed.runInInjectionContext(() =>
      toSignal(TestBed.inject(DESKTOP_PRODUCT_NAV), { requireSync: true }),
    )();

  const secretsManagerRoute = () => routes[0].children![0];

  beforeEach(() => {
    const secretList = mock<SecretListService>();
    secretList.list$.mockReturnValue(of({ status: "loaded", secrets: [] }));
    account = new BehaviorSubject<{ id: string } | null>({ id: "first" });
    status = new BehaviorSubject<AuthenticationStatus>(AuthenticationStatus.Unlocked);
    flag = new BehaviorSubject(true);
    orgs = new BehaviorSubject([organization()]);
    organizations$.mockReset().mockImplementation((id) => (id === "first" ? orgs : nextAccount));
    getFeatureFlag$.mockReset().mockReturnValue(flag);

    // Exercise the real child route without bootstrapping the vault layout or session services.
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            canMatch: routes[0].canMatch,
            path: "",
            // Swap the real Secrets Manager services for a stub; the route's own providers
            // would otherwise shadow anything provided to TestBed.
            children: [
              {
                ...secretsManagerRoute(),
                providers: [{ provide: SecretListService, useValue: secretList }],
              },
            ],
          },
          { path: "", pathMatch: "full", children: [] },
        ]),
        { provide: DESKTOP_PRODUCT_NAV, useFactory: productNavFactory },
        { provide: AccountService, useValue: { activeAccount$: account } },
        { provide: AuthService, useValue: { authStatusFor$: () => status } },
        { provide: OrganizationService, useValue: { organizations$ } },
        { provide: ConfigService, useValue: { getFeatureFlag$ } },
        { provide: I18nService, useValue: { t: (key: string) => key } },
      ],
    });
  });

  it("requires the desktop auth guard and defaults off", () => {
    expect(routes[0].canActivate).toContain(authGuard);
    expect(getFeatureFlagValue(null, FeatureFlag.SmDesktop)).toBe(false);
  });

  it("scopes the Secrets Manager services to its route", () => {
    const provided = (secretsManagerRoute().providers ?? []).map(
      (provider) => (provider as { provide: unknown }).provide ?? provider,
    );
    expect(provided).toEqual(expect.arrayContaining([SecretService, SecretListService]));
  });

  it("exposes the link and the Secrets Manager page for an eligible user", async () => {
    orgs.next([Object.assign(organization(), { enabled: false }), organization()]);
    expect(navigation()).toEqual(secretsManagerNav);
    expect(getFeatureFlag$).toHaveBeenCalledWith(FeatureFlag.SmDesktop);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl("/secrets-manager", SecretsManagerComponent);
    expect(harness.routeNativeElement?.querySelector("h1")?.textContent?.trim()).toBe(
      "secretsManager",
    );
  });

  it.each([
    ["no account", () => account.next(null)],
    ["logged out", () => status.next(AuthenticationStatus.LoggedOut)],
    ["locked", () => status.next(AuthenticationStatus.Locked)],
    ["flag off", () => flag.next(false)],
    ["no confirmed organizations", () => orgs.next([])],
    ["disabled organization", () => orgs.next([Object.assign(organization(), { enabled: false })])],
    [
      "no entitlement",
      () => orgs.next([Object.assign(organization(), { useSecretsManager: false })]),
    ],
    [
      "no user access",
      () => orgs.next([Object.assign(organization(), { accessSecretsManager: false })]),
    ],
    ["organization lookup failed", () => orgs.error(new Error("unavailable"))],
  ] as const)("hides navigation and rejects direct links with %s", async (_, deny) => {
    deny();
    expect(navigation()).toBeNull();
    await RouterTestingHarness.create("/secrets-manager");
    expect(TestBed.inject(Router).url).toBe("/");
  });

  it("drops stale access immediately on account switch", () => {
    const values: unknown[] = [];
    const subscription = TestBed.inject(DESKTOP_PRODUCT_NAV).subscribe((value) =>
      values.push(value),
    );
    account.next({ id: "second" });
    expect(organizations$).toHaveBeenLastCalledWith("second");
    orgs.next([organization()]);
    expect(values.at(-1)).toBeNull();
    nextAccount.next([organization()]);
    expect(values.at(-1)).toEqual(secretsManagerNav);
    subscription.unsubscribe();
  });

  it.each([
    ["revocation", () => orgs.next([])],
    ["lock", () => status.next(AuthenticationStatus.Locked)],
    ["logout", () => account.next(null)],
    ["account switch", () => account.next({ id: "second" })],
    ["flag disabled", () => flag.next(false)],
  ] as const)("leaves the open page on %s", async (_, revoke) => {
    const harness = await RouterTestingHarness.create("/secrets-manager");
    const navigate = jest.spyOn(TestBed.inject(Router), "navigateByUrl");
    revoke();
    await harness.fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith("/", { replaceUrl: true });
  });
});
