# Active website workspace

Use C:\Users\noahs\.vscode\nowahspov as the canonical project location.
The website files live directly at this root; there is no active site-build subfolder.
Read WORKSPACE.md and DEPLOYMENT.md before deployment work.
Preserve the newer website and local media. .consolidated-from-documents contains
archived older versions and tooling; do not build or deploy that archive.
Use deploy.ps1 -CheckOnly for local validation. Publish only when requested.
Current frontend hosting uses Cloudflare Pages. Read CLOUDFLARE.md. Run deploy.ps1 to publish the frontend and AWS videos; deploy-aws.ps1 is the preserved AWS-only fallback. The live booking WebsiteOrigin must match the Cloudflare production URL.
