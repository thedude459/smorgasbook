# 6. The makers' own libraries for S3 and Vercel Blob

Date: 2026-12-29

## Situation

Scans are kept in a folder, in S3-compatible storage or in Vercel Blob (HOST-3). The app only saves, reads and deletes whole files. Every request to S3 must be signed, and a mistake there could let someone in or lock a family out.

## Decision

`@aws-sdk/client-s3` and `@vercel/blob`, each used in one file and loaded only if the host chose it.

What else we looked at for S3:

- **aws4fetch** only signs, which would be enough. It is tiny, but its last release was in August 2024.
- **s3mini** is small and maintained, but new, and few people look after it.
- **Signing it ourselves** is not hard, but goes against our own rule for encryption and storage.

The AWS library is the largest of these: over 20 MB to install, of which about 2 MB end up in the Docker image. In return, AWS maintains it, and on AWS a site can use the computer's role, so that there is no key to leak. Vercel's library does the same with the project's identity.

## Consequences

- The AWS library has releases almost daily. Dependabot groups them once a week.
- Its newer checksums are off, because not every compatible service knows them. HTTPS protects the files on the way.
- Tests run against a real S3-compatible server. Vercel Blob has none, so a stand-in checks how we use the library, and a person checks the real service before each release.
- Uploads go through the app, which can check them, and no bucket needs rules for other sites. Files over about 4 MB on Vercel need another way, which comes with whole PDFs.
