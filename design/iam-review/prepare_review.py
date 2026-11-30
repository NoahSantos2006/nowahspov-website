from pathlib import Path
import json

base = Path(r"C:/Users/noahs/Documents/ChatGPT/nowahspov Website/design/iam-review")
account = "586481704063"
region = "us-west-2"
stack = "nowahspov"
arn = lambda service, resource: f"arn:aws:{service}:{region}:{account}:{resource}"
role_arns = [
    f"arn:aws:iam::{account}:role/{stack}-BookingFunctionRole-*",
    f"arn:aws:iam::{account}:role/{stack}-NotifyFunctionRole-*",
]
boundary_arn = f"arn:aws:iam::{account}:policy/{stack}-runtime-boundary"
refs = {
    service: json.loads((base / f"service-{service}.json").read_text())
    for service in [
        "iam",
        "cloudformation",
        "s3",
        "cloudfront",
        "lambda",
        "dynamodb",
        "sqs",
        "cloudwatch",
        "apigateway",
        "logs",
        "ssm",
        "ses",
    ]
}
known = {
    service: {a["Name"] for a in data["Actions"]} for service, data in refs.items()
}


def statement(sid, actions, resources, condition=None):
    for action in actions:
        service, name = action.split(":", 1)
        assert name in known[service], f"Unknown IAM action: {action}"
    s = {"Sid": sid, "Effect": "Allow", "Action": actions, "Resource": resources}
    if condition:
        s["Condition"] = condition
    return s


S = []
S.append(
    statement(
        "DeployOnlyWebsiteStack",
        [
            "cloudformation:CreateChangeSet",
            "cloudformation:DescribeChangeSet",
            "cloudformation:ExecuteChangeSet",
            "cloudformation:DeleteChangeSet",
            "cloudformation:DescribeStacks",
            "cloudformation:DescribeStackEvents",
            "cloudformation:DescribeEvents",
            "cloudformation:DescribeStackResources",
            "cloudformation:GetTemplate",
            "cloudformation:ListStackResources",
        ],
        [arn("cloudformation", "stack/nowahspov/*")],
    )
)
S.append(
    statement(
        "ValidateTemplate",
        ["cloudformation:ValidateTemplate", "cloudformation:GetTemplateSummary"],
        ["*"],
    )
)
buckets = [
    f"arn:aws:s3:::nowahspov-sitebucket-*",
    f"arn:aws:s3:::nowahspov-deploy-artifacts-{account}-{region}",
]
S.append(
    statement(
        "ProjectBucketConfiguration",
        [
            "s3:CreateBucket",
            "s3:GetBucketLocation",
            "s3:ListBucket",
            "s3:GetBucketPolicy",
            "s3:PutBucketPolicy",
            "s3:DeleteBucketPolicy",
            "s3:GetBucketPublicAccessBlock",
            "s3:PutBucketPublicAccessBlock",
            "s3:GetBucketOwnershipControls",
            "s3:PutBucketOwnershipControls",
            "s3:GetBucketVersioning",
            "s3:PutBucketVersioning",
            "s3:GetEncryptionConfiguration",
            "s3:PutEncryptionConfiguration",
            "s3:GetBucketTagging",
            "s3:PutBucketTagging",
            "s3:GetBucketAcl",
        ],
        buckets,
    )
)
S.append(
    statement(
        "ProjectBucketReads",
        [
            "s3:GetAccelerateConfiguration",
            "s3:GetBucketCORS",
            "s3:GetBucketLogging",
            "s3:GetBucketNotification",
            "s3:GetBucketObjectLockConfiguration",
            "s3:GetBucketWebsite",
            "s3:GetLifecycleConfiguration",
            "s3:GetReplicationConfiguration",
            "s3:ListBucketMultipartUploads",
        ],
        buckets,
    )
)
S.append(
    statement(
        "WebsiteUploads",
        [
            "s3:GetObject",
            "s3:GetObjectVersion",
            "s3:PutObject",
            "s3:DeleteObject",
            "s3:AbortMultipartUpload",
            "s3:ListMultipartUploadParts",
        ],
        [b + "/*" for b in buckets],
    )
)
S.append(
    statement(
        "CreateDistributionAndPrivateOrigin",
        [
            "cloudfront:CreateDistribution",
            "cloudfront:CreateOriginAccessControl",
            "cloudfront:CreateResponseHeadersPolicy",
        ],
        ["*"],
    )
)
S.append(
    statement(
        "ManageAccountDistribution",
        [
            "cloudfront:GetDistribution",
            "cloudfront:GetDistributionConfig",
            "cloudfront:UpdateDistribution",
            "cloudfront:DeleteDistribution",
            "cloudfront:CreateInvalidation",
            "cloudfront:GetInvalidation",
            "cloudfront:ListTagsForResource",
            "cloudfront:TagResource",
            "cloudfront:UntagResource",
        ],
        [f"arn:aws:cloudfront::{account}:distribution/*"],
    )
)
S.append(
    statement(
        "ManagePrivateOrigin",
        [
            "cloudfront:GetOriginAccessControl",
            "cloudfront:GetOriginAccessControlConfig",
            "cloudfront:UpdateOriginAccessControl",
            "cloudfront:DeleteOriginAccessControl",
        ],
        [f"arn:aws:cloudfront::{account}:origin-access-control/*"],
    )
)
S.append(
    statement(
        "ManageSecurityHeaders",
        [
            "cloudfront:GetResponseHeadersPolicy",
            "cloudfront:GetResponseHeadersPolicyConfig",
            "cloudfront:UpdateResponseHeadersPolicy",
            "cloudfront:DeleteResponseHeadersPolicy",
        ],
        [f"arn:aws:cloudfront::{account}:response-headers-policy/*"],
    )
)
S.append(
    statement(
        "ManageBookingTable",
        [
            "dynamodb:CreateTable",
            "dynamodb:DescribeTable",
            "dynamodb:UpdateTable",
            "dynamodb:DeleteTable",
            "dynamodb:DescribeContinuousBackups",
            "dynamodb:UpdateContinuousBackups",
            "dynamodb:DescribeTimeToLive",
            "dynamodb:UpdateTimeToLive",
            "dynamodb:ListTagsOfResource",
            "dynamodb:TagResource",
            "dynamodb:UntagResource",
            "dynamodb:GetResourcePolicy",
        ],
        [arn("dynamodb", "table/nowahspov-Inquiries-*")],
    )
)
S.append(
    statement(
        "ManageFailedNotificationQueue",
        [
            "sqs:CreateQueue",
            "sqs:DeleteQueue",
            "sqs:GetQueueAttributes",
            "sqs:GetQueueUrl",
            "sqs:ListQueueTags",
            "sqs:SetQueueAttributes",
            "sqs:TagQueue",
            "sqs:UntagQueue",
        ],
        [arn("sqs", "nowahspov-FailedNotifications-*")],
    )
)
S.append(
    statement(
        "ManageBookingFunctions",
        [
            "lambda:CreateFunction",
            "lambda:GetFunction",
            "lambda:GetFunctionConfiguration",
            "lambda:UpdateFunctionCode",
            "lambda:UpdateFunctionConfiguration",
            "lambda:DeleteFunction",
            "lambda:PutFunctionConcurrency",
            "lambda:DeleteFunctionConcurrency",
            "lambda:GetFunctionConcurrency",
            "lambda:GetFunctionCodeSigningConfig",
            "lambda:GetFunctionRecursionConfig",
            "lambda:GetRuntimeManagementConfig",
            "lambda:ListTags",
            "lambda:TagResource",
            "lambda:UntagResource",
            "lambda:AddPermission",
            "lambda:GetPolicy",
            "lambda:RemovePermission",
        ],
        [
            arn("lambda", "function:nowahspov-BookingFunction-*"),
            arn("lambda", "function:nowahspov-NotifyFunction-*"),
        ],
    )
)
S.append(
    statement(
        "CreateProjectStreamMapping",
        ["lambda:CreateEventSourceMapping"],
        ["*"],
        {
            "ArnLike": {
                "lambda:FunctionArn": arn(
                    "lambda", "function:nowahspov-NotifyFunction-*"
                )
            }
        },
    )
)
S.append(
    statement(
        "ManageProjectStreamMapping",
        [
            "lambda:GetEventSourceMapping",
            "lambda:UpdateEventSourceMapping",
            "lambda:DeleteEventSourceMapping",
        ],
        [arn("lambda", "event-source-mapping:*")],
        {
            "ArnLike": {
                "lambda:FunctionArn": arn(
                    "lambda", "function:nowahspov-NotifyFunction-*"
                )
            }
        },
    )
)
S.append(
    statement(
        "StreamMappingTags",
        ["lambda:ListTags", "lambda:TagResource", "lambda:UntagResource"],
        [arn("lambda", "event-source-mapping:*")],
    )
)
S.append(
    statement(
        "ManageRegionalHttpApi",
        [
            "apigateway:GET",
            "apigateway:POST",
            "apigateway:PUT",
            "apigateway:PATCH",
            "apigateway:DELETE",
        ],
        [
            f"arn:aws:apigateway:{region}::/apis",
            f"arn:aws:apigateway:{region}::/apis/*",
            f"arn:aws:apigateway:{region}::/tags/*",
        ],
    )
)
S.append(
    statement(
        "ManageNotificationFailureAlarm",
        [
            "cloudwatch:PutMetricAlarm",
            "cloudwatch:DescribeAlarms",
            "cloudwatch:DeleteAlarms",
            "cloudwatch:ListTagsForResource",
            "cloudwatch:TagResource",
            "cloudwatch:UntagResource",
        ],
        [arn("cloudwatch", "alarm:nowahspov-FailureAlarm-*")],
    )
)
S.append(
    statement(
        "CreateBoundedLambdaRoles",
        ["iam:CreateRole", "iam:PutRolePermissionsBoundary"],
        role_arns,
        {"ArnEquals": {"iam:PermissionsBoundary": boundary_arn}},
    )
)
S.append(
    statement(
        "ManageOnlyLambdaRolePolicies",
        [
            "iam:GetRole",
            "iam:DeleteRole",
            "iam:GetRolePolicy",
            "iam:PutRolePolicy",
            "iam:DeleteRolePolicy",
            "iam:ListRolePolicies",
            "iam:ListAttachedRolePolicies",
            "iam:TagRole",
            "iam:UntagRole",
        ],
        role_arns,
    )
)
S.append(
    statement(
        "AttachLambdaServicePolicies",
        ["iam:AttachRolePolicy", "iam:DetachRolePolicy"],
        role_arns,
        {
            "ArnEquals": {
                "iam:PolicyARN": [
                    "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole",
                    "arn:aws:iam::aws:policy/service-role/AWSLambdaDynamoDBExecutionRole",
                ]
            }
        },
    )
)
S.append(
    statement(
        "PassOnlyBoundedLambdaRoles",
        ["iam:PassRole"],
        role_arns,
        {"StringEquals": {"iam:PassedToService": "lambda.amazonaws.com"}},
    )
)
S.append(
    statement(
        "ManageTurnstileSecret",
        ["ssm:PutParameter", "ssm:GetParameter"],
        [arn("ssm", "parameter/nowahspov/turnstile")],
    )
)
policy = {"Version": "2012-10-17", "Statement": S}
compact = json.dumps(policy, separators=(",", ":"))
print("Deployment policy size:", len(compact), "characters")
assert len(compact) < 10240, "Exceeds IAM user inline policy quota"
(base / "nowahspov-deployer-policy.json").write_text(
    json.dumps(policy, indent=2) + "\n"
)
B = [
    statement(
        "ProjectFunctionLogs",
        ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"],
        [arn("logs", "log-group:/aws/lambda/nowahspov-*")],
    ),
    statement(
        "SaveInquiries",
        ["dynamodb:PutItem"],
        [arn("dynamodb", "table/nowahspov-Inquiries-*")],
    ),
    statement(
        "ReadInquiryStream",
        ["dynamodb:DescribeStream", "dynamodb:GetRecords", "dynamodb:GetShardIterator"],
        [arn("dynamodb", "table/nowahspov-Inquiries-*/stream/*")],
    ),
    statement("DiscoverStreams", ["dynamodb:ListStreams"], ["*"]),
    statement(
        "ReadTurnstileSecret",
        ["ssm:GetParameter"],
        [arn("ssm", "parameter/nowahspov/turnstile")],
    ),
    statement(
        "SendBookingNotifications",
        ["ses:SendEmail"],
        [arn("ses", "identity/nowahspov@gmail.com")],
        {"StringEquals": {"ses:FromAddress": "nowahspov@gmail.com"}},
    ),
    statement(
        "RecordFailedNotifications",
        ["sqs:SendMessage"],
        [arn("sqs", "nowahspov-FailedNotifications-*")],
    ),
]
(base / "nowahspov-runtime-boundary.json").write_text(
    json.dumps({"Version": "2012-10-17", "Statement": B}, indent=2) + "\n"
)
print("Prepared deployment policy and runtime boundary. No policies applied.")
