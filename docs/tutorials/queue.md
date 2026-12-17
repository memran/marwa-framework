# Queue Guide

This guide covers using the queue system for background job processing.

## Overview

The queue system allows you to defer expensive tasks to be processed later:

- Send emails asynchronously
- Process uploads
- Generate reports
- API callouts

## Configuration

### config/queue.php

```php
return [
    'enabled' => true,
    'driver' => env('QUEUE_DRIVER', 'file'),
    'default' => 'default',
    'path' => storage_path('queue'),
    'retryAfter' => 60,
    'tries' => null,
];
```

## Creating Jobs

### Basic Job

```php
// app/Jobs/SendWelcomeEmail.php
<?php

declare(strict_types=1);

namespace App\Jobs;

use Marwa\Framework\Queue\QueuedJob;
use Marwa\Framework\Queue\MailJob;

final class SendWelcomeEmail implements MailJob
{
    public function __construct(
        private string $email,
        private string $name
    ) {}

    public function payload(): array
    {
        return [
            'email' => $this->email,
            'name' => $this->name,
        ];
    }

    public function handle(): void
    {
        // Send email
        mail($this->email, 'Welcome!', "Hi {$this->name}, welcome!");
    }
}
```

### Closure Job

```php
use Marwa\Framework\Facades\Queue;

Queue::push(function () {
    // Expensive operation
    logger()->info('Background job executed');
});
```

## Dispatching Jobs

### From Controller

```php
use Marwa\Framework\Facades\Queue;

public function store(Request $request): Response
{
    // Dispatch immediately
    Queue::push(new SendWelcomeEmail(
        email: $request->input('email'),
        name: $request->input('name')
    ));

    return response()->json(['message' => 'Queued']);
}
```

### With Delay

```php
// Delay for 5 minutes
Queue::push(new SendWelcomeEmail(...), delaySeconds: 300);
```

### To Specific Queue

```php
// Process in 'emails' queue
Queue::push(new SendWelcomeEmail(...), queue: 'emails');
```

## Processing Jobs

### Run Queue Worker

```bash
php marwa queue:work
```

`queue:work` is persistent by default. Run it under a process supervisor for production, or stop it manually with your terminal/process manager.

### Process Specific Queue

```bash
php marwa queue:work --queue=emails
```

### Process All Queues

```bash
php marwa queue:work --queue=default,emails
```

### Bounded Runs

```bash
# Process one job and exit, or exit immediately if no job is available
php marwa queue:work --once

# Drain currently available jobs and exit when the queue is empty
php marwa queue:work --stop-when-empty

# Exit after a fixed number of jobs or seconds
php marwa queue:work --max-jobs=100
php marwa queue:work --max-time=3600
```

## Queue Commands

| Command | Description |
|---------|-------------|
| `queue:work` | Process queued jobs persistently by default |

## Monitoring

### Check Queue Status

```php
use Marwa\Framework\Facades\Queue;

$status = Queue::status();
```

### Job History

Jobs are stored in `storage/queue/` directory.

## Configuration Options

### config/queue.php

```php
return [
    'enabled' => true,
    'default' => 'default',
    'path' => storage_path('queue'),
    'retryAfter' => 60,
    
    'connections' => [
        'default' => [
            'driver' => 'file', // or 'sync' for immediate
        'path' => storage_path('queue/default'),
        'retryAfter' => 60,
        ],
        'emails' => [
            'driver' => 'file',
            'path' => storage_path('queue/emails'),
            'retryAfter' => 120,
        ],
    ],
];
```

## Error Handling

### Failed Job Callback

```php
// In a service provider
public function boot(): void
{
    Queue::failed(function (QueuedJob $job, \Throwable $e) {
        logger()->error('Job failed', [
            'job' => $job->name(),
            'error' => $e->getMessage(),
        ]);
    });
}
```

## Best Practices

### 1. Keep Jobs Small

```php
// Good - delegate to service
public function handle(): void
{
    $service = app(NotificationService::class);
    $service->sendWelcome($this->email);
}

// Bad - too much logic
public function handle(): void
{
    // Complex processing...
}
```

### 2. Use Idempotent Jobs

```php
public function handle(): void
{
    // Check if already processed
    if ($this->isAlreadyProcessed()) {
        return;
    }
    // Process...
}
```

### 3. Queue-Specific Processing

```php
// High priority - process immediately
Queue::push(new ProcessPayment(...), queue: 'payments');

// Low priority - batch later
Queue::push(new GenerateReport(...), queue: 'reports');
```

## Troubleshooting

### Jobs Not Processing

1. Check queue is enabled in config
2. Ensure storage is writable
3. Run worker: `php marwa queue:work`

### All Jobs Fail

Check failed job logs in `storage/logs/`

## Database queue reservations and worker limits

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

## Related

- [Console Commands](../console/index.md) - CLI reference
- [Mail Tutorial](../tutorials/mail.md) - Sending emails
- [Scheduling](scheduling.md) - Scheduled tasks
