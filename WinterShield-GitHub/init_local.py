"""Initialize only the local emulator. Reuse an existing V1 table without clearing it."""

import time
import socket
import boto3

for _ in range(35):
    try:
        socket.create_connection(("127.0.0.1", 8000), timeout=1).close()
        break
    except OSError:
        time.sleep(1)
else:
    raise SystemExit("DynamoDB Local is unavailable on port 8000.")
client = boto3.client(
    "dynamodb",
    region_name="us-east-1",
    endpoint_url="http://127.0.0.1:8000",
    aws_access_key_id="local",
    aws_secret_access_key="local",
)
try:
    client.describe_table(TableName="WinterShield")
except client.exceptions.ResourceNotFoundException:
    client.create_table(
        TableName="WinterShield",
        AttributeDefinitions=[dict(AttributeName="id", AttributeType="S")],
        KeySchema=[dict(AttributeName="id", KeyType="HASH")],
        BillingMode="PAY_PER_REQUEST",
    )
client.get_waiter("table_exists").wait(TableName="WinterShield")
print("DynamoDB Local ready. V3 uses separate records.")
