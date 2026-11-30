import unittest
from unittest.mock import patch
import notify


class NotificationTests(unittest.TestCase):
    def record(self):
        return {
            "eventName": "INSERT",
            "dynamodb": {
                "SequenceNumber": "123",
                "NewImage": {
                    "email": {"S": "client@example.com"},
                    "message": {"S": "<script>untrusted text</script>"},
                },
            },
        }

    @patch.dict(
        "os.environ",
        {
            "SENDER_EMAIL": "sender@example.com",
            "NOTIFICATION_EMAIL": "owner@example.com",
        },
    )
    @patch("notify.boto3.client")
    def test_uses_fixed_recipient_and_plain_text(self, client):
        result = notify.handler({"Records": [self.record()]}, None)
        args = client.return_value.send_email.call_args.kwargs
        self.assertEqual(args["Destination"]["ToAddresses"], ["owner@example.com"])
        self.assertEqual(args["ReplyToAddresses"], ["client@example.com"])
        self.assertIn("Text", args["Message"]["Body"])
        self.assertEqual(result["batchItemFailures"], [])

    @patch.dict(
        "os.environ",
        {
            "SENDER_EMAIL": "sender@example.com",
            "NOTIFICATION_EMAIL": "owner@example.com",
        },
    )
    @patch("notify.boto3.client")
    def test_failed_email_requests_stream_retry(self, client):
        client.return_value.send_email.side_effect = RuntimeError("SES unavailable")
        result = notify.handler({"Records": [self.record()]}, None)
        self.assertEqual(result["batchItemFailures"], [{"itemIdentifier": "123"}])
