# Security Policy

Link Graph is a local-first desktop application for OSINT,
relationship analysis and investigation management.

Because investigations may contain sensitive personal information,
protecting case data is a priority.

## Supported Versions

Security updates are provided for the latest stable release.

| Version | Security Support |
|---------|------------------|
| 0.3.0   | Supported        |
| 2.4.x   | Unsupported      |
| 2.0.x   | Unsupported      |
| Earlier | Unsupported      |

Version 0.3.0 follows 2.4.0 under the new versioning scheme.

## Reporting a Vulnerability

Please report security vulnerabilities privately through
[GitHub Security Advisories](https://github.com/Liubomyr2006/Link-Graph/security/advisories/new).

Include the following information whenever possible:

- Affected version and operating system.
- Description of the vulnerability.
- Steps to reproduce the issue.
- Expected and actual behavior.
- Potential security impact.
- Suggested fix, if available.

Use fictional investigation data when demonstrating an issue.

Do not publish vulnerability details in public issues,
discussions or pull requests before a fix is available.

## Security Scope

Reports concerning the following areas are particularly welcome:

- Unauthorized access to protected cases.
- Exposure of passwords or investigation data.
- Case encryption and password management.
- Encrypted archives and database backups.
- Session locking and access control.
- Unsafe handling of imported files.
- Cross-site scripting and injection vulnerabilities.
- Path traversal and unauthorized file access.
- Sensitive information exposed through reports or logs.
- Vulnerabilities in third-party dependencies.

## Data Protection

Link Graph stores investigation data locally using SQLite.

Available security features include:

- Password-protected cases.
- Encrypted case exports (.lgcase).
- Encrypted database backups (.lgbackup).
- Case password management.
- Manual and automatic session locking.

Case encryption is optional. Locking an unencrypted case
does not encrypt its contents on disk.

There is no password recovery mechanism for encrypted cases.
Keep passwords and backup copies in a secure location.

Deleting a case does not remove previously created backups.

## Network Access

Link Graph can operate offline. Some optional features require
connections to external services.

These include GitHub searches, DNS lookups and website
metadata requests.

Consider the sensitivity of investigation data before
submitting queries to external services.

## Responsible Disclosure

Security researchers are welcome to investigate Link Graph
within environments they own or have permission to test.

Please avoid:

- Accessing other people's private information.
- Testing against systems without authorization.
- Disrupting third-party services.
- Sharing confidential investigation data.
- Publicly disclosing unresolved vulnerabilities.

The maintainer will review submitted reports, assess their
impact and coordinate fixes where appropriate.

Researchers may receive public credit for confirmed
vulnerabilities with their consent.

## Release Integrity

Official releases are distributed through
[GitHub Releases](https://github.com/Liubomyr2006/Link-Graph/releases).

Windows builds for version 0.3.0 are distributed without
an Authenticode signature.

SHA-256 checksums are provided to verify file integrity.
Checksums alone do not authenticate the publisher.

## Maintainer

[Liubomyr Yanchuk](https://github.com/Liubomyr2006)
