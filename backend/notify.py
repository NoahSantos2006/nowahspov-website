import os
import boto3
from boto3.dynamodb.types import TypeDeserializer


def handler(event, context):
    deserialize = TypeDeserializer().deserialize
    failures = []
    for record in event.get("Records", []):
        if record.get("eventName") != "INSERT":
            continue
        try:
            item = {
                k: deserialize(v) for k, v in record["dynamodb"]["NewImage"].items()
            }
            body = "New nowahspov booking inquiry\n\n" + "\n\n".join(
                f"{key}: {item.get(key, '')}"
                for key in [
                    "id",
                    "createdAt",
                    "name",
                    "email",
                    "shootType",
                    "date",
                    "location",
                    "message",
                ]
            )
            boto3.client("ses").send_email(
                Source=os.environ["SENDER_EMAIL"],
                Destination={"ToAddresses": [os.environ["NOTIFICATION_EMAIL"]]},
                ReplyToAddresses=[item["email"]],
                Message={
                    "Subject": {
                        "Data": "New nowahspov booking inquiry",
                        "Charset": "UTF-8",
                    },
                    "Body": {"Text": {"Data": body, "Charset": "UTF-8"}},
                },
            )
        except Exception:
            print("Inquiry notification failed")
            failures.append({"itemIdentifier": record["dynamodb"]["SequenceNumber"]})
    return {"batchItemFailures": failures}
