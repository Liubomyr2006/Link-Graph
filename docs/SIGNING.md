# Windows installer signing

The [Code signing policy](../README.md#code-signing-policy) describes roles and release status. A normal push runs the unsigned Windows build. The optional signing job is for the installer only. It does not publish releases or sign the portable package, bundled libraries or the executable inside the installer.

## After SignPath Foundation approval

1. Enable MFA on GitHub and SignPath. Use the [GitHub integration](https://docs.signpath.io/trusted-build-systems/github) for the approved project. Grant the SignPath GitHub App access only to Link-Graph. Link the project to the GitHub.com trusted build system.
2. Have SignPath configure the [installer artifact rules](../packaging/signpath-installer.xml) for the project. Limit the trusted pipeline to this repository and the Windows Desktop workflow on the reviewed default branch. Require manual approval by the maintainer. Update the filename and product version in the rules with each version change.
3. Restrict the GitHub environment `signpath` to the default branch. Store a submitter-only token in its secret `SIGNPATH_API_TOKEN`. Set the environment variables `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_SIGNING_POLICY_SLUG` and `SIGNPATH_ARTIFACT_CONFIGURATION_SLUG` to the assigned values. Do not put credentials in the repository or a support request.
4. Review the exact commit and its tests. In Actions, run **Windows Desktop** on the default branch and enable **Request a SignPath Foundation signature for the x64 installer**. The build job uploads a ZIP containing only the unsigned installer for origin verification.
5. Check the commit, build origin, filename, version and signing policy in SignPath. Approve only the intended request. The job waits up to one hour. The normal Windows artifact remains unsigned. Only `LinkGraph-Setup-x64-signed` contains the verified signed installer and its new SHA-256 checksum.
6. Verify the signed artifact independently before release. Label signed and unsigned files separately. Do not reuse the unsigned checksum or replace published assets silently.

The workflow checks an embedded Authenticode signature, the SignPath Foundation publisher, the timestamp certificate and PE product metadata. A missing setting or invalid result stops signing. There is no self-signed fallback.
