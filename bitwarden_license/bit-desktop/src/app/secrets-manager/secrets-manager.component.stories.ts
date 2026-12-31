import { provideNoopAnimations } from "@angular/platform-browser/animations";
import { Router } from "@angular/router";
import { applicationConfig, Meta, moduleMetadata, StoryObj } from "@storybook/angular";
import { map, NEVER, Observable, of } from "rxjs";

import { SecretListView, SecretProjectView } from "@bitwarden/bit-sm";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { STORY_NOW } from "@bitwarden/storybook";

import { SecretListService, SecretListState } from "./secret-list.service";
import { SecretsManagerAccessService } from "./secrets-manager-access.service";
import { SecretsManagerComponent } from "./secrets-manager.component";

function organization(id: string, name: string) {
  return Object.assign(Object.create(Organization.prototype) as Organization, { id, name });
}

function secret(name: string, projectName?: string) {
  return Object.assign(new SecretListView(), {
    id: `secret-${name}`,
    name,
    revisionDate: STORY_NOW.toISOString(),
    projects: projectName
      ? [
          Object.assign(new SecretProjectView(), {
            id: `project-${projectName}`,
            name: projectName,
          }),
        ]
      : [],
  });
}

const loaded: SecretListState = {
  status: "loaded",
  secrets: [secret("EXAMPLE_API_TOKEN", "Example service"), secret("SAMPLE_DATABASE_URL")],
};

function setup(organizations: Organization[], list$: Observable<SecretListState>) {
  const organizations$ = of(organizations);
  return [
    applicationConfig({
      providers: [
        provideNoopAnimations(),
        // The page only leaves via navigateByUrl when access is lost; stories never lose it.
        { provide: Router, useValue: { navigateByUrl: () => Promise.resolve(true) } },
      ],
    }),
    moduleMetadata({
      providers: [
        {
          provide: SecretsManagerAccessService,
          useValue: {
            organizations$,
            allowed$: organizations$.pipe(map((orgs) => orgs.length > 0)),
          },
        },
        { provide: SecretListService, useValue: { list$: () => list$ } },
      ],
    }),
  ];
}

const exampleOrg = organization("org-example", "Example Organization");

export default {
  title: "Desktop/Secrets Manager/Secrets Manager Page",
  component: SecretsManagerComponent,
} as Meta<SecretsManagerComponent>;

type Story = StoryObj<SecretsManagerComponent>;

/** One eligible organization: no organization picker. */
export const Default: Story = { decorators: setup([exampleOrg], of(loaded)) };

export const SeveralOrganizations: Story = {
  decorators: setup([exampleOrg, organization("org-sample", "Sample Organization")], of(loaded)),
};

export const Loading: Story = { decorators: setup([exampleOrg], NEVER) };

export const LoadFailed: Story = {
  decorators: setup([exampleOrg], of<SecretListState>({ status: "error" })),
};
