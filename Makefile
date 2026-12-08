.PHONY: deploy-package openapi label install setup run web test lint format sample benchmarks evaluate
install:      ## install backend + dev tools into the active virtualenv
	pip install -e "backend[test]" ruff
setup:        ## create tables and load the bundled sample (FULL=1 for the whole dataset)
	python scripts/bootstrap.py $(if $(FULL),--full)
run:          ## start the API on http://localhost:8000
	cd backend && uvicorn sortivra.main:create_app --factory --reload --port 8000
web:          ## start the frontend on http://localhost:5173
	cd frontend && npm install && npm run dev
test:
	cd backend && python -m pytest tests -q
	cd frontend && npm test
lint:
	ruff check backend scripts && ruff format --check backend scripts
format:
	ruff format backend scripts && ruff check --fix backend scripts
sample:       ## rebuild canonical JSONL + sample_dev from data/raw/VietJobs.csv
	python scripts/import_dataset.py data/raw/VietJobs.csv
	python scripts/import_dataset.py data/processed/vietjobs.jsonl --sample-dev
benchmarks:
	python scripts/run_benchmarks.py
evaluate:
	python scripts/run_evaluation.py
openapi:     ## regenerate docs/openapi.json (the API contract)
	python scripts/export_openapi.py
label:       ## label the relevance set by hand in the terminal
	python scripts/label_relevance.py
deploy-package:  ## build deploy/azure.zip for Azure App Service (docs/deployment.md)
	python scripts/make_deploy_db.py
	python scripts/make_azure_package.py
