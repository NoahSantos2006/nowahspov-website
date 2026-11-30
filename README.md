# nowahspov

A photography and video portfolio with a Midnight Playback visual direction, responsive galleries, featured films, home movies, and a booking inquiry form.

**Live website:** [nowahspov.pages.dev](https://nowahspov.pages.dev)  
**Repository:** [NoahSantos2006/nowahspov-website](https://github.com/NoahSantos2006/nowahspov-website)

## How it works

The frontend uses HTML, CSS, and JavaScript without a frontend framework or runtime dependencies. Node.js scripts prepare photos and videos and assemble the static site.

- **Cloudflare Pages** serves the website, optimized photos, fonts, and video posters.
- **AWS S3 and CloudFront** serve browser-ready videos. Private originals live in a separate S3 source bucket.
- **AWS API Gateway and Lambda** handle booking inquiries with Cloudflare Turnstile verification.
- **DynamoDB** stores inquiries; a stream-triggered Lambda sends email notifications through SES. Failed notification processing goes to SQS, monitored by a CloudWatch alarm.

The gallery supports category filters and a keyboard-accessible lightbox. Video players use native controls, never autoplay, and pause other players when playback starts. Featured videos are silent; home movies retain audio.

## Getting started

### Requirements

- Node.js LTS and npm.
- Python with Pillow for photo processing.
- FFmpeg and ffprobe for video conversion and posters.
- AWS CLI with access to the private media source configured in `media-source.json`.
- Cloudflare Wrangler CLI for publishing only.

The default AWS profile is `nowahspov-deployer`, in `us-west-2`. Authenticate with your authorized AWS identity before building. Set `AWS_PROFILE` to use a different source-media profile. The media scripts also support `PYTHON_BIN`, `FFMPEG_BIN`, and `FFPROBE_BIN` when tools are not found automatically.

```powershell
git clone git@github.com:NoahSantos2006/nowahspov-website.git
cd nowahspov-website
npm ci
python -m pip install Pillow
npm run dev
```

Open [localhost:4173](http://localhost:4173). The development server builds the site before serving it, updates CSS on save, and refreshes the page for other frontend changes. Stop it with Ctrl+C.

A fresh clone needs authorized S3 access to obtain originals. Originals are excluded from Git. The default build stops if media authentication, downloads, or folder validation fail.

For the existing local workspace, work directly in `C:\Users\noahs\.vscode\nowahspov`. See [WORKSPACE.md](WORKSPACE.md) for the consolidation history.

## Commands

Run these from the repository root:

| Command                     | Purpose                                                |
| --------------------------- | ------------------------------------------------------ |
| `npm run dev`               | Build and start the local preview with live reload.    |
| `npm run check`             | Check JavaScript syntax.                               |
| `npm run build`             | Download originals, process media, and build `dist/`.  |
| `npm run build:cloudflare`  | Build and prepare `dist-cloudflare/` for Pages.        |
| `npm run media:pull`        | Download source media without building the website.    |
| `npm run photos`            | Refresh the photo index and optimized exports.         |
| `npm run test:media-source` | Run media-source regression tests.                     |
| `npm run test:videos`       | Run video pipeline tests; requires FFmpeg and ffprobe. |
| `npm run format:check`      | Check formatting with Prettier.                        |
| `npm run format`            | Apply Prettier formatting.                             |
| `.\deploy.ps1 -CheckOnly`   | Check and build the Pages output without uploading.    |

`npm run check` checks syntax; it does not run the regression tests or verify deployed services.

## Managing photos and videos

S3 is the default source of truth. Upload originals directly into these prefixes in the private bucket configured in `media-source.json`:

```text
originals/
  photos/
  videos/
    hero/
    home-movies/
```

Nested media folders are not scanned. Run a build after adding, replacing, renaming, or removing originals. Restart the development server after changing media in S3; cloud uploads do not trigger local live reload.

- Photos become responsive WebP exports without copied EXIF/GPS metadata. Photo curation and processing live in `scripts/prepare_photos.py`.
- Featured clips use the first five filenames in natural numeric order. Prefix filenames with `01-`, `02-`, and so on to choose their order.
- Home movies include every supported clip, displayed six at a time.
- Video inputs support MP4, MOV, M4V, WebM, MKV, and AVI. Display titles are derived from filenames.
- Generated MP4s and JPEG posters use versioned paths. Conversion removes audio from featured clips and preserves home movie audio.

Originals download into ignored `.s3-media-cache/`; converted videos are cached in `.video-cache/`. Source originals are excluded from deployment output. Updated `assets/gallery.js` and optimized photo exports should be committed when changing the photo collection; `assets/videos.js` is generated and ignored.

If you already have local originals in `assets/photos/` and `assets/videos/`, you can intentionally build offline:

```powershell
$env:MEDIA_SOURCE = 'local'
npm run build
Remove-Item Env:MEDIA_SOURCE
```

Offline mode requires those local originals; a fresh clone does not include them. See [CLOUDFLARE.md](CLOUDFLARE.md) for the full media workflow.

## Deployment

The current Cloudflare Pages project uses Direct Upload. Pushing to GitHub does **not** publish the website; automatic GitHub deployment is not configured.

After authenticating with Wrangler and the authorized AWS profile:

```powershell
.\deploy.ps1 -CheckOnly
.\deploy.ps1
```

The publish command builds the site, validates Pages file limits, uploads videos to AWS, requests a media cache refresh, and deploys `dist-cloudflare/` to Cloudflare Pages. Video requests redirect to the existing AWS CDN.

Use `-SkipVideoUpload` only when the required videos are already uploaded. `-Profile` and `-Region` override AWS video publishing settings; source-media authentication is configured separately through `media-source.json` or `AWS_PROFILE`.

Frontend publishing does not deploy backend infrastructure. Backend changes use `infra/template.yaml` and the procedures in [DEPLOYMENT.md](DEPLOYMENT.md), including the corrected local SAM expansion helper. The booking `WebsiteOrigin` must match the exact production HTTPS origin, and its hostname must be authorized in Turnstile. Preview hostnames are not authorized for booking.

`deploy-aws.ps1` is the retained AWS-only frontend fallback. The former GitHub AWS workflow is disabled. Read [CLOUDFLARE.md](CLOUDFLARE.md) before publishing or changing hosting.

## Project layout

```text
index.html             Page markup
styles.css             Responsive styling
app.js                 Gallery, lightbox, and booking interactions
video-player.js        Video library and player behavior
desktop.js             Desktop interface behavior
config.json            Public booking API and Turnstile configuration
media-source.json      Private source bucket location and profile settings
cloudflare.json        Pages and AWS media publishing settings
assets/                Gallery data, optimized images, fonts, and local media
scripts/               Media synchronization, builds, preview, and checks
backend/               Python booking and notification functions and tests
infra/                 AWS SAM infrastructure and IAM documentation
design/                Design references
deploy.ps1             Current Cloudflare and AWS media publishing entry point
```

## Configuration and operations

`config.json` contains public browser configuration. Keep credentials, Turnstile secrets, downloaded originals, and local deployment settings out of Git. The Turnstile secret belongs in AWS SSM Parameter Store as `/nowahspov/turnstile`.

Inquiries expire through DynamoDB TTL after approximately 180 days. Stream processing is at least once, so duplicate notification emails are possible. Consult the latest entries in [DEPLOYMENT.md](DEPLOYMENT.md) for verification history and remaining operational work, including inbox delivery confirmation, alarm notifications, audit retention, and budget alerts. Earlier entries in that file describe historical deployment states.

## Further documentation

- [CLOUDFLARE.md](CLOUDFLARE.md): current hosting, media sources, and publishing.
- [DEPLOYMENT.md](DEPLOYMENT.md): backend deployment, migration records, and verification history.
- [WORKSPACE.md](WORKSPACE.md): canonical workspace and local development notes.
- [infra/iam/README.md](infra/iam/README.md): deployment permissions and runtime boundary.
