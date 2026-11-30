# Cloudflare hosting

Production frontend: https://nowahspov.pages.dev

Cloudflare Pages serves HTML, JavaScript, styles and optimized photos. AWS still
serves video files through the existing private S3/CloudFront setup and runs the
booking API, inquiry database and email notifications. Existing AWS usage costs
still apply. No custom domain registration is required for the pages.dev address.

```powershell
cd "C:\Users\noahs\.vscode\nowahspov"
.\deploy.ps1 -CheckOnly
.\deploy.ps1
```

`deploy.ps1` builds, checks Pages file limits, syncs videos to AWS, requests a
media cache refresh, then publishes `dist-cloudflare` to Cloudflare Pages.
`-SkipVideoUpload` is for updates whose video files are already on AWS.
`-Profile` and `-Region` override AWS media credentials/region.
Node.js, Python with Pillow, AWS CLI, and Wrangler are needed for a full deploy.
Cloudflare login uses `wrangler login`; AWS uses profile nowahspov-deployer.

The default build downloads source media from the private S3 originals bucket (see below). The Pages build
does not upload video files because Pages limits individual assets to 25 MiB.
Its `_redirects` file sends `/assets/videos/*` requests to the existing AWS CDN.
The build discovers videos in the two folders and generates the player library automatically.

The booking backend's WebsiteOrigin parameter must be
https://nowahspov.pages.dev, and that hostname must be allowed on the existing
Turnstile widget. Preview deployment hostnames are intentionally not authorized
for booking. Custom domains require updating those settings as well.

The previous AWS-only publishing script is preserved as deploy-aws.ps1 for
rollback. AWS infrastructure remains managed by infra/template.yaml and the
procedures in DEPLOYMENT.md. The former GitHub AWS workflow is retained with a
.disabled extension so it cannot unexpectedly publish the frontend to AWS or
reset the booking origin. No automatic GitHub publishing is configured.

Cloudflare Pages uses Direct Upload so it works with the local PowerShell
deployment flow. Switching to Git integration later requires a new Pages project.

Migration verified: frontend assets and security headers, all three video redirects/byte ranges, Turnstile hostname authorization, and booking CORS/invalid-request validation. No new inquiry or email was sent. AWS stack status: UPDATE_COMPLETE.

## Adding videos

- Top player: upload up to five clips directly to originals/videos/hero/ in the private source bucket.
- Home movies: upload clips directly to originals/videos/home-movies/ in the private source bucket. There is no app-imposed total limit; six are shown initially and More home movies loads the next six.
- Supported inputs: MP4, MOV, M4V, WebM, MKV and AVI. Files in nested folders are not scanned.
- Files are ordered by filename using natural numeric order. Prefix names with 01-, 02-, etc. to choose the order. If more than five hero clips exist, only the first five are featured and the build prints a warning.
- Titles come from filenames, with numeric ordering prefixes, underscores and hyphens cleaned up. Rename the original to change its title.
- Run deploy.ps1 after adding, removing or renaming videos in S3. The manifest and posters update during the build, so no HTML editing is needed.
- Install FFmpeg including ffprobe (or set FFMPEG_BIN and FFPROBE_BIN). The build creates H.264/AAC MP4 copies with fast-start playback and JPEG posters. Camera originals stay untouched and are excluded from the deployment output.
- Converted copies are cached in .video-cache. Unchanged clips are reused on later builds. Large home movies are only requested when a visitor plays them; playback is never automatic, and starting one player pauses the others.
- npm run dev pulls originals from S3, builds, and serves a local preview with byte-range support. Restart it after changing cloud media.

Previously uploaded raw video URLs are retained on AWS for compatibility. New players use generated, versioned MP4 paths.

Video pipeline regression tests: npm run test:videos (requires FFmpeg and ffprobe).

Featured video web copies have their audio tracks removed during conversion, so their sound cannot be enabled. Home movies retain audio. Original source files are untouched.

## S3 original media source — November 29, 2026

Builds now read originals from the private bucket configured in `media-source.json`:
`nowahspov-sitebucket-originals-586481704063`, region `us-west-2`.

Upload source media in the S3 console to:
- `originals/photos/`
- `originals/videos/hero/`
- `originals/videos/home-movies/`

Put files directly in those folders. Keep Block Public Access enabled. No public
bucket access, CORS changes, credentials in JavaScript, or presigned URLs are needed.

`npm run build`, `npm run dev`, `npm run photos`, and deployment builds pull S3
originals automatically into the ignored `.s3-media-cache/` folder before processing.
`npm run media:pull` downloads without building. AWS CLI and an authenticated
`nowahspov-deployer` profile are required; `AWS_PROFILE` overrides that name.
In CI, the configured local profile is skipped; use temporary role credentials
(e.g. GitHub OIDC), or explicitly set `AWS_PROFILE`. GitHub authentication/deploy
workflows are not configured by this change.

S3 is the source of truth: additions and replacements appear on the next build;
removed originals are removed only from the download cache, then omitted from
new output. Existing local `assets/photos/` and `assets/videos/` originals are
preserved and are not read in S3 mode. Authentication, download, or folder-layout
failures stop the build rather than silently publishing a local or empty library.
The initial folder check requires at least one photo and one video. A completely
empty gallery/library requires an intentional change to that guard.

For an intentional offline build using your preserved local originals, set
`$env:MEDIA_SOURCE = 'local'` in PowerShell, then run the build. Run
`Remove-Item Env:MEDIA_SOURCE` to return to S3 mode. The dev server checks S3 on
startup and media builds; S3 uploads do not send live-reload events. Restart
`npm run dev` after changing cloud media.

Photos still publish as optimized copies on Cloudflare Pages, and videos still
publish through the existing S3/CloudFront media origin. Downloading originals
may incur S3 request and applicable data-transfer charges. No AWS resources,
permissions, bucket settings, or live deployments are changed by these scripts.

