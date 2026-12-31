import { ChangeDetectionStrategy, Component, computed, effect, inject } from "@angular/core";
import { takeUntilDestroyed, toObservable, toSignal } from "@angular/core/rxjs-interop";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { filter, of, skipWhile, switchMap, take } from "rxjs";

import { OrganizationId } from "@bitwarden/common/types/guid";
import {
  FormFieldModule,
  SearchModule,
  SelectModule,
  SpinnerComponent,
} from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import { SecretListService, SecretListState } from "./secret-list.service";
import { SecretsListComponent } from "./secrets-list.component";
import { SecretsManagerAccessService } from "./secrets-manager-access.service";

@Component({
  selector: "app-secrets-manager",
  templateUrl: "./secrets-manager.component.html",
  imports: [
    FormFieldModule,
    I18nPipe,
    ReactiveFormsModule,
    SearchModule,
    SecretsListComponent,
    SelectModule,
    SpinnerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecretsManagerComponent {
  private readonly access = inject(SecretsManagerAccessService);
  private readonly secretList = inject(SecretListService);

  protected readonly organizationControl = new FormControl<OrganizationId | null>(null);
  protected readonly searchControl = new FormControl("", { nonNullable: true });

  protected readonly organizations = toSignal(this.access.organizations$, { initialValue: null });
  private readonly chosenOrganizationId = toSignal(this.organizationControl.valueChanges, {
    initialValue: null,
  });
  protected readonly search = toSignal(this.searchControl.valueChanges, { initialValue: "" });

  /** The chosen organization while it is still eligible, otherwise the first eligible one. */
  protected readonly organizationId = computed(() => {
    const orgs = this.organizations() ?? [];
    const chosen = this.chosenOrganizationId();
    return (orgs.find((org) => org.id === chosen) ?? orgs[0])?.id;
  });

  protected readonly state = toSignal(
    toObservable(this.organizationId).pipe(
      switchMap((id) =>
        id ? this.secretList.list$(id) : of<SecretListState>({ status: "loading" }),
      ),
    ),
    { initialValue: { status: "loading" } },
  );

  constructor() {
    // Keep the picker showing the organization whose secrets are listed.
    effect(() => {
      const id = this.organizationId() ?? null;
      if (this.organizationControl.value !== id) {
        this.organizationControl.setValue(id, { emitEvent: false });
      }
    });

    const router = inject(Router);
    this.access.allowed$
      .pipe(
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
