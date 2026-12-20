@echo off
setlocal
cd /d "%~dp0"
set AWS_ACCESS_KEY_ID=local
set AWS_SECRET_ACCESS_KEY=local
set AWS_SESSION_TOKEN=
set AWS_PROFILE=
set AWS_DEFAULT_REGION=us-east-1
set AWS_ENDPOINT_URL_DYNAMODB=
set SAM_CLI_TELEMETRY=0
where sam >nul || goto failed
docker info >nul 2>&1 || (echo Start Docker Desktop first. & goto failed)
docker network inspect wintershield-network >nul 2>&1 || docker network create wintershield-network || goto failed
docker container inspect wintershield-db >nul 2>&1
if errorlevel 1 (
  docker run -d --name wintershield-db --network wintershield-network -p 127.0.0.1:8000:8000 amazon/dynamodb-local || goto failed
) else (
  docker start wintershield-db >nul || goto failed
  docker network inspect wintershield-network --format "{{range .Containers}}{{println .Name}}{{end}}" | findstr /x wintershield-db >nul
  if errorlevel 1 docker network connect wintershield-network wintershield-db
)
py init_local.py || goto failed
py package_aws.py || goto failed
echo Open http://127.0.0.1:3000 once SAM starts. Leave this window open.
sam local start-api --template template-local.yaml --docker-network wintershield-network --port 3000
:failed
pause
