import base64
import datetime
import json
import os
import re
import urllib.parse
import urllib.request
import uuid

import boto3


def response(code, message):
    return {
        "statusCode": code,
        "headers": {"Content-Type": "application/json", "Cache-Control": "no-store"},
        "body": json.dumps({"message": message}),
    }


def validate(data):
    if not isinstance(data, dict):
        raise ValueError("Invalid submission")
    limits = {
        "name": 100,
        "email": 254,
        "shootType": 30,
        "date": 10,
        "location": 200,
        "message": 4000,
        "challengeToken": 2048,
        "website": 200,
    }
    fields = {}
    for key, limit in limits.items():
        value = data.get(key, "")
        if not isinstance(value, str) or len(value) > limit:
            raise ValueError("Invalid field")
        fields[key] = value.strip()
    if not all(
        fields[k]
        for k in ["name", "email", "shootType", "location", "message", "challengeToken"]
    ):
        raise ValueError("Missing required fields")
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", fields["email"]):
        raise ValueError("Invalid email")
    if fields["shootType"] not in {"Portraits", "Graduation", "Event", "Other"}:
        raise ValueError("Invalid shoot type")
    if len(fields["message"]) < 10:
        raise ValueError("Message is too short")
    if fields["date"]:
        datetime.date.fromisoformat(fields["date"])
    if any(c in fields["email"] for c in "\r\n"):
        raise ValueError("Invalid email")
    return fields


def handler(event, context):
    try:
        raw = event.get("body") or ""
        if len(raw) > 20000:
            return response(413, "Request too large")
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw, validate=True).decode("utf-8")
        fields = validate(json.loads(raw))
    except (ValueError, TypeError, UnicodeError):
        return response(400, "Please check the form fields")
    if fields["website"]:
        return response(400, "Invalid submission")
    try:
        secret = boto3.client("ssm").get_parameter(
            Name=os.environ["TURNSTILE_SECRET_PARAMETER"], WithDecryption=True
        )["Parameter"]["Value"]
        payload = urllib.parse.urlencode(
            {"secret": secret, "response": fields["challengeToken"]}
        ).encode()
        request = urllib.request.Request(
            "https://challenges.cloudflare.com/turnstile/v0/siteverify",
            data=payload,
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=5) as result:
            verified = json.load(result)
        expected_host = urllib.parse.urlparse(os.environ["WEBSITE_ORIGIN"]).hostname
        if not verified.get("success") or verified.get("hostname") != expected_host:
            return response(400, "Verification failed. Please try again")
        now = datetime.datetime.now(datetime.timezone.utc)
        item = {
            k: fields[k]
            for k in ["name", "email", "shootType", "date", "location", "message"]
        }
        item.update(
            id=str(uuid.uuid4()),
            createdAt=now.isoformat(),
            status="new",
            expiresAt=int(now.timestamp()) + 180 * 86400,
        )
        boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"]).put_item(Item=item)
    except Exception:
        # Do not log personal information, request bodies, or challenge tokens.
        print("Booking request could not be processed")
        return response(503, "Please try again later")
    return response(201, "Request received")
