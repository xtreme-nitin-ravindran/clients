# Desktop Secrets Manager: initial proposal

## Goal

Allow authenticated Bitwarden desktop users to browse and copy Secrets Manager secrets for which they already have access. Preserve separation between Password Manager and Secrets Manager.

Related request: https://community.bitwarden.com/t/integrate-secrets-manager-into-the-existing-bitwarden-desktop-app/102765

## First milestone (read-only)

- Add a Secrets Manager entry point in the licensed desktop client, gated by existing organization entitlements and authentication requirements.
- Reuse shared services in `bitwarden_license/bit-sm` to browse authorized organizations, projects, and secrets using the current human user session.
- Support search, explicit reveal, and copy; do not persist plaintext secrets or include them in logs, telemetry, or test fixtures.
- Respect server-side authorization, clear decrypted state on lock, logout, and account switch, and follow existing clipboard handling and timeout conventions.

Creation, editing, deletion, machine-account management, and offline access are out of scope for the first milestone.

## First implementation story

Identify the smallest licensed desktop integration seam and propose a feature-gated navigation entry with an empty, non-sensitive view. Verify it is absent in the OSS build and inaccessible to locked or ineligible users. Add targeted tests. Do not introduce duplicate API clients or change the existing vault behavior.

Before implementation, validate the design against upstream contribution guidance and seek maintainer feedback on the scope and licensed module placement. Use synthetic data for tests and a dedicated non-production account for any later live validation.

## Baseline and verification

Cloud setup reported successful Electron and native Rust builds, 1,955 passing tests, zero failures, and one existing skipped desktop test. Live Secrets Manager API operations were not verified. Reproduce relevant checks in the development task and record commands and results in the eventual PR.
