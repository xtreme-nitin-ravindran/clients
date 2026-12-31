import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Router } from "@angular/router";
import { filter, skipWhile, take } from "rxjs";

import { I18nPipe } from "@bitwarden/ui-common";

import { SecretsManagerAccessService } from "./secrets-manager-access.service";

@Component({
  selector: "app-secrets-manager",
  imports: [I18nPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<h1 class="tw-p-6">{{ "secretsManager" | i18n }}</h1>',
})
export class SecretsManagerComponent {
  constructor() {
    const router = inject(Router);
    inject(SecretsManagerAccessService)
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
