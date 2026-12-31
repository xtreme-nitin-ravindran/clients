import { NgModule } from "@angular/core";
import { RouterModule, Routes } from "@angular/router";

import { authGuard } from "@bitwarden/angular/auth/guards";
import {
  DESKTOP_PRODUCT_NAV,
  DesktopLayoutComponent,
} from "@bitwarden/desktop/app/layout/desktop-layout.component";

import {
  productNavFactory,
  provideSecretsManager,
  SecretsManagerComponent,
  secretsManagerGuard,
  secretsManagerNav,
} from "./secrets-manager";

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface RouteDataProperties {}

export const routes: Routes = [
  {
    path: "",
    // Keep the root redirect and all vault routes with the shared router.
    canMatch: [(_, segments) => segments[0]?.path === secretsManagerNav.route],
    component: DesktopLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: secretsManagerNav.route,
        component: SecretsManagerComponent,
        canActivate: [secretsManagerGuard],
        providers: provideSecretsManager(),
      },
    ],
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  providers: [{ provide: DESKTOP_PRODUCT_NAV, useFactory: productNavFactory }],
  exports: [RouterModule],
})
export class AppRoutingModule {}
