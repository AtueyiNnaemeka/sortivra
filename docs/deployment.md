# Deployment: Azure App Service (API) + Static Web Apps (frontend)

The API runs on a Linux App Service plan and the frontend on Azure Static Web Apps (free plan). This guide deploys
your own copy from a fresh clone; the project's live copy is linked in the [README](../README.md).

## What you need

- An Azure subscription ([Azure for Students](https://azure.microsoft.com/free/students/) gives credit without a card)
- [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli), Node 18+, Python 3.11 or 3.12
- The local [quick start](../README.md#run-it-locally) done, so that `sortivra.db` exists with vectors

**Cost:** the B2 plan is about $28 a month in East Asia (December 2026); the static site is free. B1 (1.75 GB) is too
small for the full application. See [Saving money](#saving-money).

## 1. Choose names

Web app names are unique across Azure, so pick your own. Student subscriptions only allow some regions; list yours
with `az policy assignment list --query "[].parameters.listOfAllowedLocations.value"`. Static Web Apps is offered in
only a few regions (East Asia is one).

```bash
az login
RG=sortivra-rg
REGION=eastasia
API=sortivra-api-yourname
WEB=sortivra-web
```

## 2. Create the resources (once)

```bash
az provider register -n Microsoft.Web --wait
az group create -n $RG -l $REGION
az appservice plan create -g $RG -n sortivra-plan --is-linux --sku B2 -l $REGION
az webapp create -g $RG -p sortivra-plan -n $API --runtime "PYTHON:3.12"
az staticwebapp create -g $RG -n $WEB -l $REGION --sku Free
SITE=https://$(az staticwebapp show -g $RG -n $WEB --query defaultHostname -o tsv)

az webapp config appsettings set -g $RG -n $API --settings SCM_DO_BUILD_DURING_DEPLOYMENT=true \
  WEBSITES_CONTAINER_START_TIME_LIMIT=900 SEMANTIC_ENABLED=true TRANSLATION_ENABLED=true FRONTEND_ORIGIN=$SITE
az webapp config set -g $RG -n $API --startup-file "sh startup.sh" --always-on true \
  --min-tls-version 1.2 --ftps-state Disabled --generic-configurations '{"healthCheckPath":"/api/v1/health"}'
az webapp update -g $RG -n $API --https-only true
```

## 3. Deploy the API

From the repository root, with the virtualenv active:

```bash
pip install -e "backend[ml,translate]"
make deploy-package        # -> deploy/azure.zip (about 430 MB with the full dataset)
az webapp deploy -g $RG -n $API --src-path deploy/azure.zip --type zip --async true
curl https://$API.azurewebsites.net/api/v1/health     # "status":"ready" after a few minutes
```

The first upload straight after changing settings can fail with a 502 while the app restarts; run it again.

The package ships whatever `sortivra.db` holds: the 5,000-job sample after the quick start, or about 35,000 jobs after
the [full import](../README.md#full-dataset-optional). Without the optional local files (translation model, English
display labels) it still deploys; the model is then downloaded on the first translation.

## 4. Deploy the frontend

```bash
cd frontend
npm install
VITE_API_BASE_URL=https://$API.azurewebsites.net/api/v1 npm run build
SWA_CLI_DEPLOYMENT_TOKEN=$(az staticwebapp secrets list -n $WEB -g $RG --query properties.apiKey -o tsv) \
  npx -y @azure/static-web-apps-cli@2 deploy dist --env production
echo $SITE
```

`public/staticwebapp.config.json` serves `index.html` for application routes, so refreshing `/results` works.

## 5. Test the deployed copy

With Google Chrome installed, still in `frontend/`:

```bash
E2E_BASE_URL=$SITE E2E_API_URL=https://$API.azurewebsites.net/api/v1 npx playwright test
```

The suite creates ordinary anonymous searches on the server. It intercepts its own "Useful match?" vote, so it adds no
votes. Against a sample-only deployment, expect the two English-label tests to fail (see the README), and run the
benchmarks before packaging so that the Insights page has data.

## How the API runs

`deploy/startup.sh`:

- copies the read-only catalogue `jobs.db` to local disk,
- keeps visitor data (runs, votes, consented profiles) in `/home/data/app.db`, which survives restarts and redeploys,
- trusts `X-Forwarded-For` only from private addresses, so visitors cannot spoof the IP used for rate limiting.

Measured on the live service with the full dataset: a search takes 120-170 ms on the server, the application uses up
to 1.6 GB of memory, and the B2 plan sits around 60-90% memory with short peaks above 90% during restarts.

## Saving money

Stopping the web app does not stop the charge for the plan. Between demos you can switch to the free F1 tier with the
two models off. This path has not been tried on Azure; without models the API used under 400 MB locally.

```bash
az webapp config appsettings set -g $RG -n $API --settings SEMANTIC_ENABLED=false TRANSLATION_ENABLED=false
az webapp config set -g $RG -n $API --always-on false
az appservice plan update -g $RG -n sortivra-plan --sku F1
```

To go back: `--sku B2`, `--always-on true`, and set both settings to `true`. To remove everything:
`az group delete -n $RG`.
