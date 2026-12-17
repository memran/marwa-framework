# Marwa Framework

**Build a modular PHP application. Choose which features each installation runs.**

Marwa is a PHP 8.2+ framework for teams building web apps and APIs from a shared codebase. Keep a feature’s routes, views, commands, and migrations together. Declare what it depends on, and Marwa handles the wiring at startup.

[Get started](#start-a-new-app) · [Documentation](docs/README.md) · [Modules guide](docs/tutorials/modules.md) · [Website](https://memran.github.io/marwa-framework/)

[![Latest Version](https://img.shields.io/packagist/v/memran/marwa-framework?style=flat-square&logo=packagist&logoColor=white)](https://packagist.org/packages/memran/marwa-framework)
[![Total Downloads](https://img.shields.io/packagist/dt/memran/marwa-framework?style=flat-square)](https://packagist.org/packages/memran/marwa-framework)
[![CI](https://github.com/memran/marwa-framework/actions/workflows/ci.yml/badge.svg)](https://github.com/memran/marwa-framework/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/memran/marwa-framework?style=flat-square)](https://github.com/memran/marwa-framework/blob/main/LICENSE)
[![PHP](https://img.shields.io/badge/PHP-8.2%2B-777BB4?style=flat-square&logo=php&logoColor=white)](https://www.php.net/)

## Why Marwa?

Imagine you ship a product catalog. Some customers browse products, others take orders online, and a few also publish a blog. You want to fix a pricing bug once and ship it to every customer.

**Marwa lets you keep one implementation of each feature and choose the combination each installation boots.** The application selects the features. Each module declares its own dependencies.

For example, add this entry to the array in `modules/Shop/manifest.php`:

```php
'requires' => ['catalog'],
```

Then choose the modules in each installation’s `config/module.php` with modules enabled:

| Installation | Configuration | Modules Marwa boots |
| --- | --- | --- |
| Product directory | `'only' => ['catalog']` | Catalog |
| Online store | `'only' => ['shop']` | Shop and Catalog |
| Store with editorial content | `'only' => ['shop', 'blog']` | Shop, Catalog, and Blog |

Marwa follows dependencies recursively. If Catalog is missing, startup fails with an error naming the missing dependency. An empty `only` list boots every discovered module.

The [compiled module cache](docs/tutorials/modules.md) retains every discovered module, so changing the selection alone leaves that cache intact. [See the tests for dependency resolution and cache reuse](tests/ModuleOnlyConfigTest.php).

## Start a new app

The [Marwa starter](https://github.com/memran/marwa-php) includes the application structure, HTTP entry point, and `marwa` console.

```bash
git clone https://github.com/memran/marwa-php.git my-store
cd my-store
composer install
cp .env.example .env
php marwa make:module Catalog
```

Open `modules/Catalog/` to see what the generator created:

```text
Catalog/
├── manifest.php
├── routes/http.php
├── resources/views/index.twig
├── Console/Commands/
└── database/migrations/
```

Follow the [module setup guide](docs/tutorials/modules.md#quick-start) to check the Composer namespace mapping and enable module discovery. Marwa can then register the module’s routes, views, and providers without a separate entry in `config/app.php`.

Already have an application structure? Install the core library and follow the [HTTP entry point guide](docs/getting-started/http-entry-point.md).

```bash
composer require memran/marwa-framework
```

## Explore the framework

| What you want to do | Where to start |
| --- | --- |
| Trace a request from startup to response | [Architecture](docs/architecture.md) · [Request lifecycle](docs/architecture/boot-flow.md) · [Routing](docs/basics/routing.md) |
| Build a feature | [Controllers](docs/tutorials/controllers.md) · [Validation](docs/tutorials/validation.md) · [Twig views](docs/tutorials/view.md) |
| Work with data | [Database](docs/tutorials/database.md) · [Models](docs/tutorials/models.md) · [Seeding](docs/tutorials/seeding.md) |
| Run work outside HTTP requests | [Console](docs/tutorials/console.md) · [Queues](docs/tutorials/queue.md) · [Scheduling](docs/tutorials/scheduling.md) |
| Prepare for production | [Testing](docs/recipes/testing.md) · [Security](docs/security/security-best-practices.md) · [Deployment](docs/recipes/deployment.md) |

## Application conventions

- Generated controllers extend `Marwa\Framework\Controllers\Controller`.
- Validation failures flash `_old_input` and `errors` into the session.
- Theme manifests live in `resources/views/themes/<theme>/manifest.php` by default.
- `APP_KEY` is required for encrypted sessions.
- Modules can contribute navigation through `Marwa\Framework\Navigation\MenuRegistry` and the `menu()` helper.

## Contribute to Marwa

```bash
git clone https://github.com/memran/marwa-framework.git
cd marwa-framework
composer install
composer ci
```

Run `composer lint` after manual PHP edits before opening a PR. PHP CS Fixer output is the source of truth for import order, whitespace, braces, and blank lines.

## Running background work in production

<details>
<summary>Database queue reservations and worker limits</summary>


Database jobs are claimed with a conditional update and a random reservation token.
`queue.reservationSeconds` defaults to 300; expired reservations can be reclaimed.
Acknowledgements are fenced by token so an old worker cannot complete a reclaimed job.
`queue.tries` (or worker `--tries`) also caps crash recovery attempts. Malformed payloads
are failed and skipped. Delivery remains at least once: handlers must be idempotent.

`queue:work --job-timeout=60 --memory-limit=128 --max-jobs=1000 --max-time=3600`
adds a PCNTL deadline and recycles at a memory limit between jobs. The job deadline
must be shorter than the reservation lease. `queue.jobTimeout` defaults to zero for
compatibility; positive deadlines require PCNTL and a process supervisor. The signal
handler throws an exception; code that suppresses signals or exceptions still requires
external process limits and bounded I/O. `--timeout` remains an alias for the worker
lifetime `--max-time`, not a per-job deadline.

</details>

<details>
<summary>Background scheduling and database upgrades</summary>


Database scheduling now requires a companion `<schedule_table>_locks` table with
primary-key `name`, string(32) `token`, nullable integer `last_dispatched_at` and
`expires_at` datetime. The schedule-table generator creates both tables for new
installs; existing installations need an additive migration and a coordinated
scheduler/worker restart. Reservations use conditional claims, token-fenced state
updates and release, and keep the last automatic occurrence after completion.

Mark registered tasks `inBackground()` to reserve and enqueue a native
`ScheduledTaskJob`, or use `Scheduler::dispatch($registeredName)` for a manual run.
It requires the database scheduler store and positive `queue.jobTimeout` shorter
than `schedule.backgroundLeaseSeconds` (default 900). Expired/disabled/missing tasks
fail without executing the callback. Business exceptions are non-retryable wrapper
failures; ordinary queue jobs retain their normal retries. Handlers must still be
idempotent for process-crash redelivery. Scheduler summaries include a `queued` list,
and CLI output distinguishes queued tasks and returns failure for dispatch errors.

</details>
