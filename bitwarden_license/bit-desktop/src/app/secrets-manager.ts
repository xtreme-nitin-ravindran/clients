import { ChangeDetectionStrategy, Component, inject, Injectable } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { CanActivateFn, Router } from "@angular/router";
import {
  catchError,
  distinctUntilChanged,
  filter,
  map,
  of,
  shareReplay,
  skipWhile,
  startWith,
  switchMap,
  take,
} from "rxjs";

import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { AuthService } from "@bitwarden/common/auth/abstractions/auth.service";
import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import { FeatureFlag } from "@bitwarden/common/enums/feature-flag.enum";
import { ConfigService } from "@bitwarden/common/platform/abstractions/config/config.service";
import { I18nPipe } from "@bitwarden/ui-common";

export const secretsManagerNav = {
  route: "secrets-manager",
  label: "secretsManager",
  icon: "bwi-key",
} as const;

@Injectable({ providedIn: "root" })
export class SecretsManagerAccess {
  private readonly auth = inject(AuthService);
  private readonly config = inject(ConfigService);
  private readonly organizations = inject(OrganizationService);

  readonly allowed$ = inject(AccountService).activeAccount$.pipe(
    map((account) => account?.id),
    distinctUntilChanged(),
    switchMap((id) => {
      if (!id) {
        return of(false);
      }
      return this.auth.authStatusFor$(id).pipe(
        switchMap((status) =>
          status === AuthenticationStatus.Unlocked
            ? this.config.getFeatureFlag$(FeatureFlag.SmDesktop)
            : of(false),
        ),
        switchMap((enabled) =>
          enabled
            ? this.organizations
                .organizations$(id)
                .pipe(map((orgs) => orgs.some((org) => org.enabled && org.canAccessSecretsManager)))
            : of(false),
        ),
        catchError(() => of(false)),
        // Clear the previous account's link while the new account is being evaluated.
        startWith(null),
      );
    }),
    distinctUntilChanged(),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
}

export function productNavFactory() {
  return inject(SecretsManagerAccess).allowed$.pipe(
    map((allowed) => (allowed ? secretsManagerNav : null)),
  );
}

export const secretsManagerGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(SecretsManagerAccess).allowed$.pipe(
    filter((allowed) => allowed !== null),
    map((allowed) => allowed || router.parseUrl("/")),
  );
};

@Component({
  selector: "app-secrets-manager",
  imports: [I18nPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<h1 class="tw-p-6">{{ "secretsManager" | i18n }}</h1>',
})
export class SecretsManagerComponent {
  constructor() {
    const router = inject(Router);
    inject(SecretsManagerAccess)
      .allowed$.pipe(
        // Ignore initial resolution only. A later pending state means the account changed.
        skipWhile((allowed) => allowed === null),
        filter((allowed) => !allowed),
        take(1),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        void router.navigateByUrl("/", { replaceUrl: true });
      });
  }
}
