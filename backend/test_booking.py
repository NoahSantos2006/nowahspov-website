import json
import os
import unittest
from unittest.mock import MagicMock, patch
import booking


class BookingTests(unittest.TestCase):
    def setUp(self):
        self.fields = dict(
            name="Test",
            email="test@example.com",
            shootType="Portraits",
            date="",
            location="Santa Cruz",
            message="A graduation portrait session",
            challengeToken="test-token",
            website="",
        )

    def test_rejects_invalid_fields(self):
        for update in [
            {"email": "a\r\nb@example.com"},
            {"message": "x"},
            {"name": ["x"]},
            {"shootType": "Invalid"},
            {"date": "2026-99-99"},
        ]:
            with self.subTest(update=update), self.assertRaises(ValueError):
                booking.validate({**self.fields, **update})

    @patch.dict(
        os.environ,
        {
            "TABLE_NAME": "test",
            "TURNSTILE_SECRET_PARAMETER": "nowahspov/turnstile",
            "WEBSITE_ORIGIN": "https://example.com",
        },
    )
    @patch("booking.boto3")
    @patch("booking.urllib.request.urlopen")
    def test_verified_request_is_saved_before_success(self, urlopen, aws):
        aws.client.return_value.get_parameter.return_value = {
            "Parameter": {"Value": "secret"}
        }
        urlopen.return_value.__enter__.return_value.read.return_value = json.dumps(
            {"success": True, "hostname": "example.com"}
        ).encode()
        result = booking.handler({"body": json.dumps(self.fields)}, None)
        self.assertEqual(result["statusCode"], 201)
        item = aws.resource.return_value.Table.return_value.put_item.call_args.kwargs[
            "Item"
        ]
        self.assertNotIn("challengeToken", item)
        self.assertEqual(item["status"], "new")

    @patch.dict(
        os.environ,
        {
            "TURNSTILE_SECRET_PARAMETER": "nowahspov/turnstile",
            "WEBSITE_ORIGIN": "https://example.com",
        },
    )
    @patch("booking.boto3")
    @patch("booking.urllib.request.urlopen")
    def test_wrong_challenge_hostname_cannot_store_inquiry(self, urlopen, aws):
        urlopen.return_value.__enter__.return_value.read.return_value = json.dumps(
            {"success": True, "hostname": "attacker.example"}
        ).encode()
        self.assertEqual(
            booking.handler({"body": json.dumps(self.fields)}, None)["statusCode"], 400
        )
        aws.resource.assert_not_called()

    def test_rejects_large_and_malformed_requests(self):
        self.assertEqual(
            booking.handler({"body": "x" * 20001}, None)["statusCode"], 413
        )
        self.assertEqual(booking.handler({"body": "[]"}, None)["statusCode"], 400)


if __name__ == "__main__":
    unittest.main()
