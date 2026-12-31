import { inject } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { filter, map } from "rxjs";

import { SecretsManagerAccessService } from "./secrets-manager-access.service";

export const secretsManagerGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(SecretsManagerAccessService).allowed$.pipe(
    filter((allowed) => allowed !== null),
    map((allowed) => allowed || router.parseUrl("/")),
  );
};
