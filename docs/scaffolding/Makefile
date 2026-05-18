# Future Skills Club — dev Makefile
# Run `make help` for the full list.

DC=docker compose
PHP=$(DC) exec app php
ARTISAN=$(PHP) artisan
NPM=$(DC) exec app npm

.PHONY: help
help:  ## Show this help
	@awk 'BEGIN {FS = ":.*##"} /^[a-zA-Z_-]+:.*##/ { printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

.PHONY: up
up:  ## Start the stack
	$(DC) up -d

.PHONY: down
down:  ## Stop the stack
	$(DC) down

.PHONY: build
build:  ## Build the app image
	$(DC) build app

.PHONY: install
install:  ## Install PHP + JS deps
	$(DC) exec app composer install
	$(NPM) ci

.PHONY: migrate
migrate:  ## Run migrations
	$(ARTISAN) migrate

.PHONY: fresh
fresh:  ## Drop everything, migrate, seed (DESTRUCTIVE)
	$(ARTISAN) migrate:fresh --seed

.PHONY: seed
seed:  ## Run seeders
	$(ARTISAN) db:seed

.PHONY: test
test:  ## Run Pest with min coverage
	$(DC) exec app vendor/bin/pest --coverage --min=80

.PHONY: lint
lint:  ## Run all linters
	$(DC) exec app vendor/bin/pint --test
	$(DC) exec app vendor/bin/phpstan analyse
	$(NPM) run lint
	$(NPM) run typecheck

.PHONY: fmt
fmt:  ## Auto-format
	$(DC) exec app vendor/bin/pint
	$(NPM) run fmt

.PHONY: e2e
e2e:  ## Run Playwright
	$(NPM) run e2e

.PHONY: horizon
horizon:  ## Tail Horizon
	$(DC) logs -f horizon

.PHONY: reverb
reverb:  ## Tail Reverb
	$(DC) logs -f reverb

.PHONY: tinker
tinker:  ## Open Tinker
	$(ARTISAN) tinker

.PHONY: shell
shell:  ## Bash shell in the app container
	$(DC) exec app bash

.PHONY: i18n-check
i18n-check:  ## Ensure ar / en bundles have identical keys
	$(NPM) run i18n:check
