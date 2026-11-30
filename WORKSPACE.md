# Consolidated workspace

The active project is C:\Users\noahs\.vscode\nowahspov.
Its existing, newer website, photos, videos, backend and infrastructure were preserved.
All files from the former Documents workspace, including Git metadata and local
tools, were copied with SHA-256 verification into .consolidated-from-documents/.
Each dated snapshot contains CONSOLIDATION-MANIFEST.csv. Older conflicting files
are reference material, not the active website. The old workspace remains intact.

From PowerShell:

```powershell
cd "C:\Users\noahs\.vscode\nowahspov"
.\deploy.ps1 -CheckOnly
.\deploy.ps1
```

Deployment defaults: stack nowahspov, region us-west-2, profile nowahspov-deployer.
Override them with -StackName, -Region or -Profile. Saved deploy.local.json settings
are reused unless explicitly overridden. The public Turnstile key is read from
the current config.json. No credentials are copied into the deployment script.
Publishing updates frontend files and requests a CloudFront cache refresh;
backend/infrastructure changes follow DEPLOYMENT.md.

Media folders:

- assets/photos/: original camera photos, processed by the current build.
- assets/videos/hero/: featured video at the top.
- assets/videos/home-movies/: videos in the home movies section.

This consolidation does not publish the site. See DEPLOYMENT.md for current AWS
deployment and booking verification records.

## Cloudflare migration

Current frontend hosting uses Cloudflare Pages. Read CLOUDFLARE.md. Run deploy.ps1 to publish the frontend and AWS videos; deploy-aws.ps1 is the preserved AWS-only fallback. The live booking WebsiteOrigin must match the Cloudflare production URL.

Video players now discover clips during the build. Hero shows the first five filenames in natural order; home movies shows six per batch. See CLOUDFLARE.md for formats and ordering. FFmpeg and ffprobe are required. Camera originals stay in assets/videos; generated web copies are cached in .video-cache and packaged into dist/assets/videos.

## Local preview and live reload

Run `npm run dev` from this project root and open http://localhost:4173.
CSS saves update styles without refreshing the page. HTML, JavaScript, config,
and asset saves refresh automatically. Changes in assets/photos or the two
source-video folders run the existing media build before refreshing. Rebuild
errors are printed in the terminal; correct the source and save again.

Restart the server after editing scripts/serve.mjs itself. Stop with Ctrl+C.
The live-reload client is injected only by the local server and is not published.

## Current original media source — November 29, 2026

Normal builds and local previews now read from the private S3 bucket in
`media-source.json`. Upload originals under `originals/photos/`,
`originals/videos/hero/`, and `originals/videos/home-movies/`. Originals download
into the ignored `.s3-media-cache/` before optimization. Earlier local-folder
instructions above apply only to explicit `MEDIA_SOURCE=local` offline mode.
Local originals remain preserved. See CLOUDFLARE.md for authentication and commands.

