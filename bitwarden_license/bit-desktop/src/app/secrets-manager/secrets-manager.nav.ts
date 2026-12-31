import { inject } from "@angular/core";
import { map } from "rxjs";

import { SecretsManagerAccessService } from "./secrets-manager-access.service";

export const secretsManagerNav = {
  route: "secrets-manager",
  label: "secretsManager",
  icon: "bwi-key",
} as const;

/** Supplies the desktop layout's product link while the active account has access. */
export function productNavFactory() {
  return inject(SecretsManagerAccessService).allowed$.pipe(
    map((allowed) => (allowed ? secretsManagerNav : null)),
  );
}
