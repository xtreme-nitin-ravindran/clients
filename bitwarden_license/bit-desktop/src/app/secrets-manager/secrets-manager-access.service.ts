import { inject, Injectable } from "@angular/core";
import { catchError, distinctUntilChanged, map, of, shareReplay, startWith, switchMap } from "rxjs";

import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { AuthService } from "@bitwarden/common/auth/abstractions/auth.service";
import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import { FeatureFlag } from "@bitwarden/common/enums/feature-flag.enum";
import { ConfigService } from "@bitwarden/common/platform/abstractions/config/config.service";

/**
 * Decides whether the active account may open Secrets Manager in the desktop app.
 *
 * Emits `null` while the active account is being evaluated, then `true` only when the
 * account is unlocked, the feature flag is on, and at least one enabled organization
 * grants the user Secrets Manager access. Any error resolves to `false`.
 */
@Injectable({ providedIn: "root" })
export class SecretsManagerAccessService {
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
