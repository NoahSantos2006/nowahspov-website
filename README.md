> Hosting update: see [CLOUDFLARE.md](CLOUDFLARE.md) for the current frontend deployment. Earlier AWS-only publishing instructions below are historical.

# nowahspov — Midnight Playback

The approved Midnight Playback design, built as a responsive static portfolio with a serverless booking backend. No frontend dependencies or build framework required. Run `npm run dev` and open http://127.0.0.1:4173. Run `npm run check` and `npm run build` for syntax checks and static output.

## What works locally

- Five-memory hero slideshow with manual controls, photo categories, and a keyboard-accessible modal lightbox.
- Responsive galleries, about section, booking field validation, reduced-motion preferences.
- The portfolio uses The supplied photographs, with responsive WebP sizes, curated hero memories, category filters, and progressive loading. Movie cards remain marked as coming soon; no video footage was supplied.
- Booking stays disabled until config.json includes a bookingApiUrl and Turnstile site key. It never pretends to send an inquiry.

## AWS architecture

CloudFront → private S3 (Origin Access Control). Booking form → HTTP API Gateway → Lambda → private DynamoDB → stream-triggered Lambda → SES notification. Failed notification processing goes to an encrypted SQS queue. A CloudWatch alarm watches that queue; attach an alarm action before launch to receive alerts. Inquiries expire after approximately 180 days through DynamoDB TTL. Stream delivery is at least once, so occasional duplicate notification emails are possible.

infra/template.yaml defines the stack with AWS SAM. No AWS resources have been deployed. The stack uses its generated CloudFront hostname automatically when WebsiteOrigin is left empty. A custom domain, ACM certificate in us-east-1, DNS records, billing alerts, and an alarm notification subscription still need setup.

## Initial deployment (see DEPLOYMENT.md for the current handoff)

1. Install AWS CLI and AWS SAM CLI; authenticate using your own AWS profile. Verify the sender identity in SES in the selected region; verify the receiving email too while SES is in sandbox.
2. Create a Cloudflare Turnstile widget for your eventual website hostname. Store its secret as an SSM SecureString parameter using the default SSM encryption key. Use a parameter name without a leading slash, for example `nowahspov/turnstile`. Only its public site key goes in config.json.
3. Run `sam build --template-file infra/template.yaml`, then `sam deploy --guided`. Supply SenderEmail, NotificationEmail, TurnstileSecretParameter, and an HTTPS WebsiteOrigin placeholder such as https://example.com. No submissions should be enabled until the next steps are complete.
4. Get WebsiteUrl from stack outputs; update WebsiteOrigin to that exact origin (without trailing slash), and allow that hostname in Turnstile. Redeploy. The Lambda validates the challenge hostname; CORS alone is not spam protection.
5. Configure GitHub's production environment variables: AWS_DEPLOY_ROLE_ARN, AWS_REGION, STACK_NAME, WEBSITE_ORIGIN, TURNSTILE_SECRET_PARAMETER, SENDER_EMAIL, NOTIFICATION_EMAIL, TURNSTILE_SITE_KEY. Bootstrap a least-privilege deployment role with an OIDC trust policy restricted to this repository and the production environment. The role/provider are deliberately not auto-created by the app stack.
6. Push to main. The workflow checks code, deploys SAM, generates public config, uploads assets then index.html, invalidates affected CloudFront paths, and retains the build artifact. Current filenames use revalidation and invalidation; add content-hashed assets and immutable caching when real photo processing is implemented.
7. Verify the public page, mobile layout, bot verification, saved inquiry, and notification delivery using your own test inquiry. Configure failure-alarm notifications and AWS budget alerts. Adjust retention as needed. The stack is a scaffold until validated in AWS.

## Before launch

Confirm the draft biography and photo selection, add real video footage, confirm photo permissions, set a real contact/privacy notice, configure domain and notifications, and verify booking end to end. The optimized photo exports already omit EXIF/GPS metadata. Do not publish personal originals or client galleries in the public portfolio. Keep credentials out of this repository.

## Design reference

See design/ for the approved MiniDV Summer full-page mockup and original hero concept. The current implementation uses the approved plum-navy, lavender, rose, and peach direction, with an editorial split hero and camcorder controls. Decorative camera overlays use memory counters rather than invented capture dates.

## Your photo collection

The supplied photographs are connected through assets/gallery.js. The homepage starts with a coastal frame and five curated memories; the gallery supports categories, progressive loading, and full-size lightbox views. All photo presentation uses original color grading and preserves gallery framing. There is no original video footage yet.

Camera exports stay in assets/photos and are excluded from dist. To regenerate the three WebP sizes after adding or replacing JPGs, install Pillow and run `python scripts/prepare_photos.py`, then `npm run build`. Generated WebP files contain no copied EXIF/GPS metadata. New files get a neutral description until curated in that script. Add explicit descriptions and categories there when needed. Commit optimized outputs and assets/gallery.js for CI builds; do not commit the camera originals.

## Automatic photo synchronization

`npm run dev` and `npm run build` now refresh the photo index and remove unused optimized exports before starting. Add or delete originals in assets/photos, restart the server, and refresh the browser. `npm run photos` refreshes the index without starting a server. Python with Pillow is required locally; set PYTHON_BIN if auto-detection cannot find it. Changes while the server is already running require another restart. CI intentionally uses the committed optimized collection because originals are excluded from Git; commit the updated assets/gallery.js and assets/optimized outputs after local changes. Featured photos and video posters fall back to surviving photos when an original is deleted.
