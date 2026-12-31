import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl } from "@angular/forms";
import { provideNoopAnimations } from "@angular/platform-browser/animations";
import { provideRouter } from "@angular/router";
import { mock } from "jest-mock-extended";
import { BehaviorSubject, map, of } from "rxjs";

import { SecretListView, SecretProjectView } from "@bitwarden/bit-sm";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { OrganizationId } from "@bitwarden/common/types/guid";

import { SecretListService, SecretListState } from "./secret-list.service";
import { SecretsManagerAccessService } from "./secrets-manager-access.service";
import { SecretsManagerComponent } from "./secrets-manager.component";

function organization(id: string, name: string) {
  return Object.assign(Object.create(Organization.prototype) as Organization, { id, name });
}

function secret(name: string, projects: string[] = []) {
  return Object.assign(new SecretListView(), {
    id: `id-${name}`,
    name,
    revisionDate: "2026-01-01T00:00:00Z",
    projects: projects.map((project) =>
      Object.assign(new SecretProjectView(), { id: `p-${project}`, name: project }),
    ),
  });
}

describe("SecretsManagerComponent", () => {
  let fixture: ComponentFixture<SecretsManagerComponent>;
  let organizations: BehaviorSubject<Organization[] | null>;
  const secretList = mock<SecretListService>();
  const listsByOrganization: Record<string, SecretListState> = {};

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? "";
  const control = <T>(name: "organizationControl" | "searchControl") =>
    fixture.componentInstance[name] as unknown as FormControl<T>;

  async function render(orgs: Organization[]) {
    organizations.next(orgs);
    fixture = TestBed.createComponent(SecretsManagerComponent);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function update() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    organizations = new BehaviorSubject<Organization[] | null>(null);
    listsByOrganization["org-a"] = {
      status: "loaded",
      secrets: [secret("alpha-key", ["Payments"]), secret("beta-key")],
    };
    listsByOrganization["org-b"] = { status: "loaded", secrets: [secret("gamma-key")] };
    secretList.list$
      .mockReset()
      .mockImplementation((id: OrganizationId) => of(listsByOrganization[id]));

    TestBed.configureTestingModule({
      imports: [SecretsManagerComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        {
          provide: SecretsManagerAccessService,
          useValue: {
            organizations$: organizations,
            allowed$: organizations.pipe(map((orgs) => (orgs ? orgs.length > 0 : null))),
          },
        },
        { provide: SecretListService, useValue: secretList },
        { provide: I18nService, useValue: { t: (key: string) => key } },
      ],
    });
  });

  it("lists the only organization's secrets without an organization picker", async () => {
    await render([organization("org-a", "A")]);

    expect(secretList.list$).toHaveBeenCalledWith("org-a");
    expect(fixture.nativeElement.querySelector("bit-select")).toBeNull();
    expect(text()).toContain("alpha-key");
    expect(text()).toContain("Payments");
    expect(text()).toContain("unassigned");
  });

  it("offers a picker for several organizations and lists the chosen one", async () => {
    await render([organization("org-a", "A"), organization("org-b", "B")]);
    expect(fixture.nativeElement.querySelector("bit-select")).not.toBeNull();
    expect(control("organizationControl").value).toBe("org-a");

    control("organizationControl").setValue("org-b");
    await update();

    expect(secretList.list$).toHaveBeenLastCalledWith("org-b");
    expect(text()).toContain("gamma-key");
    expect(text()).not.toContain("alpha-key");
  });

  it("falls back to the first organization when the chosen one loses access", async () => {
    await render([organization("org-a", "A"), organization("org-b", "B")]);
    control("organizationControl").setValue("org-b");
    await update();

    organizations.next([organization("org-a", "A")]);
    await update();

    expect(secretList.list$).toHaveBeenLastCalledWith("org-a");
    expect(control("organizationControl").value).toBe("org-a");
    expect(text()).toContain("alpha-key");
  });

  it("filters by secret and project name", async () => {
    await render([organization("org-a", "A")]);

    control("searchControl").setValue("PAYMENTS");
    await update();
    expect(text()).toContain("alpha-key");
    expect(text()).not.toContain("beta-key");

    control("searchControl").setValue("nothing-matches");
    await update();
    expect(text()).toContain("secretsNoItemsTitle");
  });

  it("shows loading and error states", async () => {
    listsByOrganization["org-a"] = { status: "loading" };
    await render([organization("org-a", "A")]);
    expect(fixture.nativeElement.querySelector("bit-spinner")).not.toBeNull();

    listsByOrganization["org-b"] = { status: "error" };
    await render([organization("org-b", "B")]);
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      "errorOccurred",
    );
  });
});
