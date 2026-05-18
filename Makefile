.PHONY: install dev test migrate lint backend-shell frontend-shell

install:
	cd backend && composer install --ignore-platform-reqs
	cd frontend && pnpm install

dev:
	docker-compose up -d db redis
	cd backend && php artisan serve --port=8000 &
	cd frontend && pnpm run dev

test:
	cd backend && ./vendor/bin/pest --parallel

migrate:
	cd backend && php artisan migrate --force

migrate-fresh:
	cd backend && php artisan migrate:fresh --seed

lint:
	cd backend && ./vendor/bin/pint --test
	cd frontend && pnpm run lint

lint-fix:
	cd backend && ./vendor/bin/pint
	cd frontend && pnpm run lint:fix

build:
	cd frontend && pnpm run build

docker-up:
	docker-compose up -d

docker-down:
	docker-compose down

backend-shell:
	docker-compose exec backend bash

frontend-shell:
	docker-compose exec frontend sh
