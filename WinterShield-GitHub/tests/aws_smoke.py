"""Local service emulation and template transformation. No AWS account needed."""

from pathlib import Path
from unittest.mock import Mock, patch
import sys
import os
import boto3
from moto import mock_aws
from samtranslator.translator.transform import transform
from samtranslator.yaml_helper import yaml_parse

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
import app

os.environ["AWS_DEFAULT_REGION"] = "us-east-1"
with mock_aws(), patch.object(app, "TABLE", "drill"):
    db = boto3.client("dynamodb")
    db.create_table(
        TableName="drill",
        AttributeDefinitions=[dict(AttributeName="id", AttributeType="S")],
        KeySchema=[dict(AttributeName="id", KeyType="HASH")],
        BillingMode="PAY_PER_REQUEST",
    )
    first = app.read()
    stale = app.read()
    app.change(first, dict(action="approve", rev="0"))
    assert app.read()["phase"] == "Approved"
    try:
        app.save(stale)
        raise AssertionError("Stale write")
    except app.Conflict:
        pass
    app.change(first, dict(action="dispatch", rev=first["rev"]))
    assert app.read()["phase"] == "Dispatched"
    print("Emulated DynamoDB passed")
with patch.object(app, "MODEL", "mock"), patch("boto3.client") as client:
    client.return_value.converse.return_value = {
        "output": {
            "message": {
                "content": [
                    {"text": '{"node":11,"count":12,"priority":1,"action":"dispatch"}'}
                ]
            }
        }
    }
    assert app.extract(dict(note="fictional example")) == dict(
        node=11, count=12, priority=1
    )
    print("Mock Bedrock extraction passed")
template = yaml_parse((root / "template.yaml").read_text())
template["Resources"]["Coordinator"]["Properties"][
    "CodeUri"
] = "s3://fictional-bucket/key.zip"
loader = Mock()
loader.load.return_value = {}
expanded = transform(template, {"DemoKey": "a" * 30, "BedrockModel": ""}, loader)
assert expanded["Resources"]["Coordinator"]["Type"] == "AWS::Lambda::Function"
print("SAM transformation passed")
local = yaml_parse((root / "template-local.yaml").read_text())
local["Resources"]["Coordinator"]["Properties"][
    "CodeUri"
] = "s3://fictional-bucket/key.zip"
assert (
    transform(local, {}, loader)["Resources"]["Coordinator"]["Type"]
    == "AWS::Lambda::Function"
)
print("Local SAM transformation passed")
