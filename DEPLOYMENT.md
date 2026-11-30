# Deployment handoff

The local website now implements the approved Midnight Playback design. Nothing has been deployed to AWS. Booking notifications should go to nowahspov@gmail.com. No custom domain has been supplied; the stack can use a CloudFront URL. Videos are still coming soon because no footage has been supplied.

## Windows setup

Install AWS CLI v2 from https://awscli.amazonaws.com/AWSCLIV2.msi and AWS SAM CLI using the Windows installer linked at https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html. Open a new PowerShell window.

```powershell
aws --version
sam --version
aws login --profile nowahspov
aws sts get-caller-identity --profile nowahspov
```

Pick us-west-2 when asked for a region. AWS browser login requires CLI 2.32.0 or newer and an identity with local development sign-in permission (SignInLocalDevelopmentAccess). Organizations using IAM Identity Center should use `aws configure sso --profile nowahspov` and `aws sso login --profile nowahspov` instead. The sign-in permissions do not themselves grant permission to deploy resources; the deployment identity also needs the appropriate CloudFormation, S3, CloudFront, IAM, Lambda, API Gateway, DynamoDB, SQS, CloudWatch, SES, and SSM access. Do not paste credentials into chat or commit them.

## Remaining setup for full booking functionality

- Confirm a permitted AWS account/profile and region. Installers and account sign-in need to be completed before an actual deployment.
- Verify a sender identity in SES in that region. The receiving address also needs verification while SES is in sandbox. Use nowahspov@gmail.com as the notification recipient. A verified address can support an initial notification-only workflow; choose a domain-based sender for a branded production setup.
- Create a Turnstile widget for the final website hostname. The public site key goes in config.json; store its secret as an SSM SecureString with the default AWS SSM encryption key. The secret parameter name should omit the leading slash, for example nowahspov/turnstile.
- Confirm photo selection, draft biography and inquiry retention (currently about 180 days). The form is disabled until API and bot verification are configured; the public mailto link works meanwhile.
- Configure the failure alarm to notify the owner and set an AWS budget alert.
- Optionally supply a domain, DNS access and certificate. CloudFront's ACM certificate must be in us-east-1 even if the booking stack is in us-west-2.

## Deployment sequence

Run `npm run check` and `npm run build`. Then run `sam build --template-file infra/template.yaml` and `sam deploy --guided --profile nowahspov`. Leave WebsiteOrigin empty to use the generated CloudFront hostname automatically; specify sender, recipient and the SSM parameter name. A compatible Python runtime is needed for SAM build. Stack creation may finish before SES or Turnstile configuration; leave the form disabled until these are ready.

After infrastructure succeeds, export the stack outputs, run scripts/configure.mjs with the output JSON and TURNSTILE_SITE_KEY, rebuild, upload assets before HTML, and invalidate changed CloudFront paths. Verify the public portfolio and submit a test inquiry to confirm saved data plus notification delivery. Local mock tests do not replace this AWS end-to-end check.

The GitHub workflow is prepared for an optional future repository. Its production environment needs AWS_DEPLOY_ROLE_ARN, AWS_REGION, STACK_NAME, WEBSITE_ORIGIN (may be empty), TURNSTILE_SECRET_PARAMETER, SENDER_EMAIL, NOTIFICATION_EMAIL, TURNSTILE_SITE_KEY. Configure an OIDC deployment role restricted to that repository and environment. Updated gallery manifests and optimized photo exports must be committed; originals are intentionally ignored. Removed optimized assets are removed from the current S3 view during deployment and invalidated in CloudFront; retained S3 versions support recovery.

## Current IAM handoff

CLI login for nowahspov-deployer and SES verification for nowahspov@gmail.com
are complete in us-west-2. Project deployment permissions are prepared but NOT
applied. See [the permission review](infra/iam/README.md) before deployment.
The older guided command above is superseded: use profile nowahspov-deployer,
stack nowahspov, an explicitly created private artifact bucket with --s3-bucket,
and the required RuntimePermissionsBoundaryArn parameter described in that review.
GitHub also requires RUNTIME_BOUNDARY_ARN and SAM_ARTIFACT_BUCKET.

## First deployment execution notes

The deployment policies are now attached and the runtime boundary exists.
The account's us-west-2 Lambda concurrency quota is 10. The template intentionally
uses unreserved concurrency because a positive reservation would fail the
minimum unreserved-capacity rule. HTTP API throttling remains enabled.
Local JS checks/build, six backend tests and SAM lint passed. Four AWS Guard
rules passed: S3 encryption, public read/write prohibited, and DynamoDB PITR.
This is a targeted security check, not a complete compliance assessment.
No CloudTrail trail was configured at deployment time; durable audit retention
is not set up. Management event history is available separately.

Remote SAM transform permission is not included in the approved IAM policies.
For this deployment, sam package uploaded backend code, then the SAM CLI bundled
translator expanded the template locally into .aws-sam/expanded.json. Deploy
that file with aws cloudformation deploy and the same parameter overrides.
The repeatable expansion helper is scripts/expand-sam.py; use the Python runtime
bundled with SAM CLI or an environment containing aws-sam-translator, with
AWS_DEFAULT_REGION set. No extra AWS permissions were granted.

The optional GitHub workflow now packages and expands locally with the tested
aws-sam-translator 1.118.0 before deploying CloudFormation.
GitHub OIDC and automated deployment are not configured yet. The public form
must remain disabled until Turnstile is configured for the CloudFront hostname.

## Deployment retry

Owner approved nowahspov-deploy-fix; attached it as an inline user policy.
The failed stack was deleted while skipping an absent stream-mapping reference.
The previous photo bucket and inquiry table were retained, not erased.
A fresh stack deployment is underway with rollback disabled to preserve
resources for repair if another permission problem occurs.
Current distribution: E7W9MC4AQAUA5; hostname d13lw0gwk85bdl.cloudfront.net.
Current private site bucket: nowahspov-sitebucket-xsdmwc97k4tk.
Optimized portfolio files were uploaded. Booking configuration remains disabled
until the Turnstile secret exists and the widget allows the current hostname.
The public site key has been saved in config.json; no secret is saved locally.

## Corrected Parameter Store name

The secret must be created as /nowahspov/turnstile, with the leading slash.
Earlier instructions omitting that slash are superseded. The template now
requires a fully qualified parameter name and builds its IAM resource ARN
without adding a second slash. The boundary and deployment IAM policies already
reference the correct ARN parameter/nowahspov/turnstile and need no changes.

## Live deployment status

Stack nowahspov reached UPDATE_COMPLETE in us-west-2.
Live URL: https://d13lw0gwk85bdl.cloudfront.net
Booking API: https://ujkp66wwrl.execute-api.us-west-2.amazonaws.com/bookings
SecureString /nowahspov/turnstile exists; only its name and type were checked.
Public booking configuration was uploaded and /config.json invalidated.
HTTPS returns 200 with CSP, HSTS and nosniff. Invalid POST {} returns 400 with
correct CORS origin. Browser rendering shows the portfolio and loaded photos
without horizontal overflow. Turnstile currently reports error 110200 (domain
not authorized); the owner must add the current hostname to the widget.
No successful booking submission or notification email has been verified yet.
The form's submit button remains disabled when verification fails.
Outstanding launch operations: end-to-end inquiry/email test, failure-alarm
notification destination, durable CloudTrail retention, budget alert, and
post-deployment permission tightening. Existing GitHub OIDC is not configured.

## Booking form verified after hostname update

Turnstile now accepts d13lw0gwk85bdl.cloudfront.net. A real browser submission
using synthetic details (name Deployment test, type Other, no requested shoot
or date) displayed Request received. Inquiry id:
802d3f8c-383b-478d-9bfd-c39af30fc2c8, created 2026-11-24T23:33:04Z.
DynamoDB confirmed the saved test record. Notification Lambda invocation
0b48bb1c-6caa-4d78-a403-77781c32eeaa completed without a logged failure;
the failure queue had zero visible and in-flight messages. No customer data
or secret values were printed during verification. Actual inbox receipt at
nowahspov@gmail.com remains for the owner to confirm. The connected Gmail
account is a different account, so its empty search does not establish delivery.
The test inquiry was retained and is clearly labelled as a deployment test.
The earlier hostname-blocker notes are superseded by this successful form test.

## Cloudflare Pages migration

The frontend has moved to https://nowahspov.pages.dev. deploy.ps1 now publishes
Cloudflare Pages and syncs video files to the existing AWS media bucket/CDN.
AWS booking, inquiry storage, notification delivery and video hosting remain.
Read CLOUDFLARE.md for the current deployment commands. The previous AWS frontend
workflow is preserved as .github/workflows/deploy-aws.yml.disabled.

The first origin-only stack update rolled back because the deployed, locally
expanded SAM template contained an empty literal in the custom-origin branch of
HTTP API CORS. The corrected template restores Ref WebsiteOrigin there, and
scripts/expand-sam.py now preserves original CORS origin expressions after SAM
translation. Local cfn-lint and a real SAM-expansion regression check passed.
The hosting migration's snapshots/change sets are under .hosting-migration/.

When changing the public hostname, set WebsiteOrigin to the exact HTTPS origin
and authorize its hostname in Turnstile. Keep CORS and the Lambda hostname check
aligned. Do not replace the parameter reference with its translation-time value.

## Cloudflare cutover verified — November 24, 2026

Production: https://nowahspov.pages.dev
First deployment: https://ef034e5a.nowahspov.pages.dev
CloudFormation nowahspov reached UPDATE_COMPLETE with WebsiteOrigin set to
https://nowahspov.pages.dev. Only BookingApi and BookingFunction changed, without
replacement. The Turnstile widget allows the new hostname and retains the old
CloudFront hostname. Browser inspection confirmed the homepage and photo gallery;
Turnstile automatically enabled the form during inspection.

HTTP checks passed for HTML, JavaScript, CSS, public config, photo manifest and an
optimized image. CSP and nosniff headers are present. All three video URLs redirect
to the AWS CDN and return correct HTTP 206 byte ranges. Booking OPTIONS accepts
the Cloudflare origin, and an invalid POST is rejected with HTTP 400 and the
correct CORS header. No new inquiry or notification email was generated for this
migration. A successful inquiry/email test after the cutover remains unverified.
The earlier successful AWS-hosted booking test remains documented above.

Future frontend/media releases use deploy.ps1. Backend changes must preserve the
WebsiteOrigin parameter and use the corrected scripts/expand-sam.py helper.
The old CloudFront site remains available as retained infrastructure/media origin;
its booking form is not authorized by the new single-origin backend configuration.
Rollback to AWS hosting requires changing WebsiteOrigin back and redeploying the
AWS frontend; running deploy-aws.ps1 alone does not change the backend origin.

## Folder-driven video players — November 24, 2026

Published https://28c31677.nowahspov.pages.dev to https://nowahspov.pages.dev.
The top player discovers the first five hero clips in natural filename order;
home movies includes every supported file and renders six per batch. Current
library: P1010016.MOV in hero, compilation.mp4 and greedy.mp4 in home-movies.
Native controls provide playback, volume, timeline and fullscreen; starting
one player pauses the others. Videos do not autoplay. Generated H.264/AAC MP4s
and JPEG posters use content-versioned URLs. Original camera files are untouched
and are no longer copied into new deployment output. Existing raw AWS objects
were retained. Total optimized video size is approximately 41.3 MiB.

Checks: syntax/build; isolated FFmpeg MOV conversion and poster generation;
natural ordering and five-hero cap; home discovery beyond six; cache reuse;
original preservation and removal detection; browser five-selector navigation,
wraparound and home pagination from six to eight with focus on the new player;
local and live HTTP 206 byte ranges; live posters/manifest/player markup;
actual browser playback of all three clips and pause-on-other-player behavior.
No booking submission or email was generated. Prior source is preserved in
.hosting-migration/video-players-before/. Run npm run test:videos for the isolated
video pipeline checks. See CLOUDFLARE.md for adding and ordering clips.

Featured-video audio removal: published https://b2af4a2a.nowahspov.pages.dev to production. Live FFprobe confirms both featured MP4s contain a video stream and no audio tracks; home movie audio remains present. The build uses a separate silent-hero cache key and removes audio from every future featured web copy. Source originals are preserved.
