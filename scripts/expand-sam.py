"""Expand a packaged SAM template using the translator bundled with SAM CLI.
Usage: expand-sam.py packaged.yaml expanded.json [parameters.json]
Set AWS_DEFAULT_REGION to the deployment region. This script makes no AWS writes.
"""

import copy
import json
import sys
from pathlib import Path
from samtranslator.translator.translator import Translator
from samtranslator.parser.parser import Parser
from samtranslator.yaml_helper import yaml_parse

source, destination = map(Path, sys.argv[1:3])
parameters = (
    json.loads(Path(sys.argv[3]).read_text(encoding="utf-8-sig"))
    if len(sys.argv) > 3
    else {}
)
template = yaml_parse(source.read_text(encoding="utf-8-sig"))
# SAM resolves refs in HTTP API CORS using translation-time parameter defaults.
# Keep these CloudFormation expressions dynamic so later domain updates work.
cors_origins = {
    name: copy.deepcopy(resource["Properties"]["CorsConfiguration"]["AllowOrigins"])
    for name, resource in template["Resources"].items()
    if resource["Type"] == "AWS::Serverless::HttpApi"
    and isinstance(resource.get("Properties", {}).get("CorsConfiguration"), dict)
    and "AllowOrigins" in resource["Properties"]["CorsConfiguration"]
}
policies = {
    name: "arn:aws:iam::aws:policy/service-role/" + name
    for name in ["AWSLambdaBasicExecutionRole", "AWSLambdaDynamoDBExecutionRole"]
}
result = Translator(policies, Parser()).translate(template, parameters)
for name, origins in cors_origins.items():
    result["Resources"][name]["Properties"]["Body"]["x-amazon-apigateway-cors"][
        "allowOrigins"
    ] = origins
assert "Transform" not in result
assert all(
    not item["Type"].startswith("AWS::Serverless::")
    for item in result["Resources"].values()
)
destination.parent.mkdir(parents=True, exist_ok=True)
destination.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
print(
    f"Expanded {len(result['Resources'])} CloudFormation resources locally; CORS origin references preserved"
)
