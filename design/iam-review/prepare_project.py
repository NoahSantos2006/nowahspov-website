from pathlib import Path
import shutil
import json

project = Path("C:/Users/noahs/.vscode/nowahspov")
review = Path("C:/Users/noahs/Documents/ChatGPT/nowahspov Website/design/iam-review")
target = project / "infra/iam"
target.mkdir(exist_ok=True)
for name in [
    "nowahspov-deployer-policy.json",
    "nowahspov-runtime-boundary.json",
    "nowahspov-deployer-policy-validation.json",
    "nowahspov-runtime-boundary-validation.json",
]:
    shutil.copy2(review / name, target / name)
shutil.copy2(
    review.parent / "runtime-policy-autopilot.json",
    target / "runtime-policy-autopilot.json",
)

template = project / "infra/template.yaml"
text = template.read_text(encoding="utf-8")
if "RuntimePermissionsBoundaryArn:" not in text:
    text = text.replace(
        "Parameters:\n",
        "Metadata:\n  AWSToolsMetrics:\n    AWSAgentToolkit: aws-cloudformation@3\nParameters:\n  RuntimePermissionsBoundaryArn:\n    Type: String\n    Description: Pre-created permissions boundary limiting the two Lambda execution roles; see infra/iam/README.md.\n    AllowedPattern: 'arn:aws:iam::[0-9]{12}:policy/nowahspov-runtime-boundary'\n",
        1,
    )
    for name in ["BookingFunction", "NotifyFunction"]:
        before = f"  {name}:\n    Type: AWS::Serverless::Function\n    Properties:\n"
        after = f"""  {name}:
    Type: AWS::Serverless::Function
    Metadata:
      com.aws.cloudformation.Context:
        why: Limit execution-role privileges independently of deployment permissions.
        must: Keep the pre-created boundary attached; see infra/iam/README.md.
    Properties:
      PermissionsBoundary: !Ref RuntimePermissionsBoundaryArn
"""
        assert before in text
        text = text.replace(before, after, 1)
    template.write_text(text, encoding="utf-8")

workflow = project / ".github/workflows/deploy.yml"
text = workflow.read_text(encoding="utf-8")
if "RUNTIME_BOUNDARY_ARN:" not in text:
    text = text.replace(
        "          NOTIFICATION_EMAIL: ${{ vars.NOTIFICATION_EMAIL }}",
        "          NOTIFICATION_EMAIL: ${{ vars.NOTIFICATION_EMAIL }}\n          RUNTIME_BOUNDARY_ARN: ${{ vars.RUNTIME_BOUNDARY_ARN }}\n          SAM_ARTIFACT_BUCKET: ${{ vars.SAM_ARTIFACT_BUCKET }}",
    )
    text = text.replace("--resolve-s3", '--s3-bucket "$SAM_ARTIFACT_BUCKET"')
    text = text.replace(
        '"NotificationEmail=$NOTIFICATION_EMAIL"',
        '"NotificationEmail=$NOTIFICATION_EMAIL"\n          "RuntimePermissionsBoundaryArn=$RUNTIME_BOUNDARY_ARN"',
    )
    workflow.write_text(text, encoding="utf-8")

readme = """# Proposed deployment permissions — not applied

Account: 586481704063. Region: us-west-2. Stack name must be **nowahspov**.
Identity: IAM user **nowahspov-deployer**, using its existing short-lived CLI login.

## Approval scope

After explicit approval, create the managed policy `nowahspov-runtime-boundary`
from `nowahspov-runtime-boundary.json`, then attach `nowahspov-deployer-policy.json`
as the inline user policy `nowahspov-project-deployment`.
This does not deploy the website or create hosting resources.
The deployer cannot edit this boundary policy, remove it from the execution roles,
create IAM users/access keys, or pass arbitrary roles to services.
The boundary limits maximum permissions; the functions still need their normal
execution policies. It does not grant permissions by itself.

## Deployment policy statements

| Statement | Purpose and scope |
| --- | --- |
| DeployOnlyWebsiteStack | Create, inspect, execute and clean up change sets for the nowahspov stack only. |
| ValidateTemplate | Validate templates and summarize them before resource IDs exist. |
| ProjectBucketConfiguration | Configure project site buckets and the exact deployment artifact bucket. |
| ProjectBucketReads | Read configuration needed by the S3 CloudFormation resource provider. |
| WebsiteUploads | Upload, read, replace and remove objects only in those buckets. |
| CreateDistributionAndPrivateOrigin | Create CloudFront distribution, private origin access and security headers. Creation uses wildcard resources. |
| ManageAccountDistribution | Manage distributions and invalidate caches in this account; tighten to the deployed distribution ID after first deployment. |
| ManagePrivateOrigin | Manage account origin access controls; tighten to the deployed ID afterward. |
| ManageSecurityHeaders | Manage account response headers policies; tighten to the deployed ID afterward. |
| ManageBookingTable | Configure only the generated nowahspov inquiry table. No general booking-record read permission. |
| ManageFailedNotificationQueue | Configure only the generated project failure queue. |
| ManageBookingFunctions | Deploy and configure only the two generated project functions. |
| CreateProjectStreamMapping | Create stream mapping only for the project notification function. |
| ManageProjectStreamMapping | Inspect/change/remove mappings only for that function. |
| StreamMappingTags | Manage mapping tags in this account/region; tighten to its mapping ID afterward. |
| ManageRegionalHttpApi | Manage HTTP APIs in us-west-2. Broader than this website until its API ID exists; tighten afterward. |
| ManageNotificationFailureAlarm | Manage only the generated project alarm. |
| CreateBoundedLambdaRoles | Create only the two execution-role name patterns, requiring the approved boundary. |
| ManageOnlyLambdaRolePolicies | Read/change inline policies and tags or delete those two roles. Boundary removal is excluded. |
| AttachLambdaServicePolicies | Attach/detach only the two named AWS Lambda managed execution policies. |
| PassOnlyBoundedLambdaRoles | Pass only those roles, only to Lambda. |
| ManageTurnstileSecret | Write/read only the nowahspov/turnstile parameter. |

CloudFront and HTTP API permissions are initially broader than the site. This is
not AdministratorAccess and is not perfectly restricted to a single website.
Delete/update permissions support infrastructure updates and rollback.
The user inline policy is below the 10,240-character aggregate limit, assuming
no other user inline policies; it exceeds the single managed-policy size limit.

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
"""
(target / "README.md").write_text(readme, encoding="utf-8")

deployment = project / "DEPLOYMENT.md"
text = deployment.read_text(encoding="utf-8")
if "## Current IAM handoff" not in text:
    text += """\n## Current IAM handoff\n\nCLI login for nowahspov-deployer and SES verification for nowahspov@gmail.com\nare complete in us-west-2. Project deployment permissions are prepared but NOT\napplied. See [the permission review](infra/iam/README.md) before deployment.\nThe older guided command above is superseded: use profile nowahspov-deployer,\nstack nowahspov, an explicitly created private artifact bucket with --s3-bucket,\nand the required RuntimePermissionsBoundaryArn parameter described in that review.\nGitHub also requires RUNTIME_BOUNDARY_ARN and SAM_ARTIFACT_BUCKET.\n"""
    deployment.write_text(text, encoding="utf-8")
print(
    "Prepared review files, bounded SAM roles, and matching pipeline inputs. No AWS mutations."
)
