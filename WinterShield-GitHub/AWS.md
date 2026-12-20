# Optional AWS demo

The local app is complete without AWS. These steps create billable resources. Use a separate demo account or sandbox, agree on a budget, and remove the stack after the event. The repository includes infrastructure code. It contains no account credentials or deployed endpoint.

## Design

The browser calls one HTTP API. Lambda serves the site and handles the same JSON API as the local server. DynamoDB stores the dispatch board, sessions, case and event records, inventory and a separate simulation. A conditional write rejects concurrent changes. Bedrock is optional and only used when a user requests field extraction. The backend discards original notes and photos after processing.

The HTML, CSS and JavaScript shell is public on the deployed endpoint. The simulator API checks a shared key sent in a custom header. Anyone with that key can approve or reset the whole drill. The browser keeps the key in session storage. Use only in a controlled demo, with fictional inputs. Close the tab afterward. Use identity-based authorization and separate roles before any broader access.

## Deploy

Use Python 3.12, configured AWS credentials and the AWS SAM CLI. Run in the extracted project root. Start with the model field blank.

```sh
python package_aws.py
sam validate --lint
sam build
sam deploy --guided
```

1. Use a unique stack name such as `wintershield-demo` and a region you control.
2. For DemoKey generate a random private value with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Copy it into the guided prompt. Keep it out of source control, recordings and chat.
3. Leave BedrockModel empty for the initial deployment. Review the IAM role and the changes before applying. The gateway itself uses no authorizer. The key is checked inside Lambda. Avoid saving guided parameters to a shared config.
4. Run `python demo_codes.py` privately and enter DemoKey. Open the Dashboard URL and sign in with a derived code for the selected profile. Share only individual codes with invited testers. The separate simulator at /simulation accepts the master DemoKey, so keep it operator-only.
5. Re-run the staging command and SAM build before deploying any source changes.

## Optional AI path

Choose a regional, directly invokable foundation model available to your account that supports Converse, system messages, text and JPEG input. Supply its model ID for BedrockModel in a guided update. The role is scoped to that regional model. Cross-region inference profiles need different permissions and are outside this template.

Choose New report. Confirm the Bedrock label appears. Enter a short fictional report or upload a JPEG of a written fictional report under 1 MB. Select Ask Bedrock. Check the proposed location, number and flags before confirming. The app can still submit manually when the model is unavailable. Clear the model parameter on the next deployment to return to the local classifier.

For optional local model testing install boto3 in the Python environment, configure AWS credentials and region, and set BEDROCK_MODEL before starting the app. This still makes paid network requests. Do not use real photos of people.

## Cleanup

Export your drill before deleting the stack. Use the same account, region and stack name used for deployment.

```sh
sam delete --stack-name wintershield-demo
```

Check the account for retained log groups, deployment artifacts and other resources. No automatic teardown is configured.

## Verification boundary

The included smoke test transforms the SAM template locally with a placeholder packaged S3 URI, emulates DynamoDB and stubs the model response. AWS deployment, IAM permissions, costs, cloud latency, model availability, microphone recognition and live model quality must be verified in the intended account and browser.

For local SAM use start_sam_windows.bat and template-local.yaml. The cloud template is template.yaml. The V3 dispatch keys begin with ws3#. Simulator records are separate.
