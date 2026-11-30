# Proposed deployment permissions — not applied

Account: 586481704063. Region: us-west-2. Stack name must be **nowahspov**.
Identity: IAM user **nowahspov-deployer**, using its existing short-lived CLI login.

## Approval scope

After explicit approval, create the managed policy `nowahspov-runtime-boundary`
from `nowahspov-runtime-boundary.json`, then attach `nowahspov-deployer-policy.json`
as two customer managed policies named `nowahspov-deploy-1` and `nowahspov-deploy-2`, using the two split JSON files, then attach both to the user. Do not attach the combined JSON document.
This does not deploy the website or create hosting resources.
The deployer cannot edit this boundary policy, remove it from the execution roles,
create IAM users/access keys, or pass arbitrary roles to services.
The boundary limits maximum permissions; the functions still need their normal
execution policies. It does not grant permissions by itself.

## Deployment policy statements

| Statement                          | Purpose and scope                                                                                                           |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| DeployOnlyWebsiteStack             | Create, inspect, execute and clean up change sets for the nowahspov stack only.                                             |
| ValidateTemplate                   | Validate templates and summarize them before resource IDs exist.                                                            |
| ProjectBucketConfiguration         | Configure project site buckets and the exact deployment artifact bucket.                                                    |
| ProjectBucketReads                 | Read configuration needed by the S3 CloudFormation resource provider.                                                       |
| WebsiteUploads                     | Upload, read, replace and remove objects only in those buckets.                                                             |
| CreateDistributionAndPrivateOrigin | Create CloudFront distribution, private origin access and security headers. Creation uses wildcard resources.               |
| ManageAccountDistribution          | Manage distributions and invalidate caches in this account; tighten to the deployed distribution ID after first deployment. |
| ManagePrivateOrigin                | Manage account origin access controls; tighten to the deployed ID afterward.                                                |
| ManageSecurityHeaders              | Manage account response headers policies; tighten to the deployed ID afterward.                                             |
| ManageBookingTable                 | Configure only the generated nowahspov inquiry table. No general booking-record read permission.                            |
| ManageFailedNotificationQueue      | Configure only the generated project failure queue.                                                                         |
| ManageBookingFunctions             | Deploy and configure only the two generated project functions.                                                              |
| CreateProjectStreamMapping         | Create stream mapping only for the project notification function.                                                           |
| ManageProjectStreamMapping         | Inspect/change/remove mappings only for that function.                                                                      |
| StreamMappingTags                  | Manage mapping tags in this account/region; tighten to its mapping ID afterward.                                            |
| ManageRegionalHttpApi              | Manage HTTP APIs in us-west-2. Broader than this website until its API ID exists; tighten afterward.                        |
| ManageNotificationFailureAlarm     | Manage only the generated project alarm.                                                                                    |
| CreateBoundedLambdaRoles           | Create only the two execution-role name patterns, requiring the approved boundary.                                          |
| ManageOnlyLambdaRolePolicies       | Read/change inline policies and tags or delete those two roles. Boundary removal is excluded.                               |
| AttachLambdaServicePolicies        | Attach/detach only the two named AWS Lambda managed execution policies.                                                     |
| PassOnlyBoundedLambdaRoles         | Pass only those roles, only to Lambda.                                                                                      |
| ManageTurnstileSecret              | Write/read only the nowahspov/turnstile parameter.                                                                          |

CloudFront and HTTP API permissions are initially broader than the site. This is
not AdministratorAccess and is not perfectly restricted to a single website.
Delete/update permissions support infrastructure updates and rollback.
IAM user inline policies have a 2,048-character aggregate limit. The combined document exceeds that limit and the 6,144-character single managed-policy limit. Use the two split documents as separate customer managed policies instead.

## Runtime boundary

The boundary caps execution roles at project log writes, inquiry insertion,
inquiry stream reads, stream discovery metadata, reading the single Turnstile
parameter, SES email from the verified sender, and failure queue writes.
KMS decryption is restricted to SSM handling that parameter in us-west-2.
Sender and recipient are currently nowahspov@gmail.com. The runtime code fixes
the notification recipient; the SES boundary restricts the sender identity.

## Validation and reproduction

Both proposed documents were checked with AWS IAM Access Analyzer ValidatePolicy:
zero findings. Saved results are beside the policies. This validates policy
syntax and AWS checks, not a completed deployment or a guarantee of sufficient
permissions. Deployment and public booking end-to-end tests remain outstanding.

The runtime SDK analysis was generated locally using this complete command:

```powershell
uvx iam-policy-autopilot@latest generate-policies 'C:/Users/noahs/.vscode/nowahspov/backend/booking.py' 'C:/Users/noahs/.vscode/nowahspov/backend/notify.py' --region us-west-2 --account 586481704063 --service-hints dynamodb ssm ses --pretty
```

Its unmodified baseline is `runtime-policy-autopilot.json`; it is not an attachment
proposal. Deployment permissions and the permissions boundary use the AWS Service
Authorization Reference because Autopilot does not generate SAM deployment
policies or boundaries. IAM action names were checked against the published
service-reference JSON documents and resource-provider handler permissions.

## Deployment inputs

Use stack name nowahspov, profile nowahspov-deployer, and us-west-2.
Create a separate, private artifact bucket named
`nowahspov-deploy-artifacts-586481704063-us-west-2` before deployment.
Use `sam deploy --s3-bucket` with that bucket instead of `--resolve-s3`.
Pass RuntimePermissionsBoundaryArn as
`arn:aws:iam::586481704063:policy/nowahspov-runtime-boundary`.
The optional GitHub production environment additionally needs
RUNTIME_BOUNDARY_ARN and SAM_ARTIFACT_BUCKET. Its OIDC role is not configured yet.
Keep the booking form disabled until Turnstile is configured and a real test
inquiry has been saved and delivered. Connect the failure alarm before launch.

## Console size workaround

Use nowahspov-deployer-part-1.json and nowahspov-deployer-part-2.json in place
of the combined deployment document. Together these contain exactly the same
statements, with no added or removed permissions. Each file is below 6,144
characters even including whitespace. Create two customer managed policies under IAM > Policies > Create policy,
named nowahspov-deploy-1 and nowahspov-deploy-2, then attach both to the user under Add permissions > Attach policies directly. Do not attach the combined
version as well. The separate runtime boundary remains unchanged.
These must be managed policies, not inline policies. Splitting does not bypass the 2,048-character aggregate user inline-policy limit.

## Approved deployment correction

The owner explicitly approved attaching nowahspov-deploy-fix.json. It was
attached as the inline user policy nowahspov-deploy-fix. AWS Access Analyzer
reported zero findings. The two original managed policies remain attached.
The correction allows mapping configuration reads in us-west-2, API stage
management in us-west-2 (needed for tag-on-create), and deletion of only the
nowahspov stack. It does not grant account-wide administrator access.
The broader API stage scope includes other HTTP API stages in that region.

The first deployment rolled back after event mapping reads and API stage tags
were denied. Its old CloudFront distribution was deleted. Retained bucket
nowahspov-sitebucket-g73zwpk9zlrd still holds the first optimized photo upload.
The failed stack has a stale mapping reference whose GetEventSourceMapping
returns ResourceNotFound. Cleanup uses --retain-resources NotifyFunctionNewInquiry
for that absent mapping; other retained resources remain protected.
DeleteEventSourceMapping under the original ARN/condition scope was denied
with Resource '*'. No further IAM permissions were added for that action.
