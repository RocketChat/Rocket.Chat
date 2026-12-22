import { monitorEventLoopDelay } from 'node:perf_hooks';
import { getHeapStatistics } from 'node:v8';

import { nodeHandler } from '@rocket.chat/http-router';
import { getDb } from '@rocket.chat/models';
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

import { nodeLoggerMiddleware } from '../api/v1/middlewares/logger';
import { httpApp } from '../lib/http/httpServer';
import { HttpLogger } from '../lib/logger/http';
import { SystemLogger } from '../lib/logger/system';

export function pingMongo() {
	return getDb().command({ ping: 1 });
}

function respondUncached(c: Context, statusCode: ContentfulStatusCode, body: object) {
	return c.json(body, statusCode, {
		'Cache-Control': 'no-cache, no-store, must-revalidate',
		'Pragma': 'no-cache',
		'Expires': '0',
	});
}

const logRequest = nodeHandler(nodeLoggerMiddleware(HttpLogger));

/**
 * DEPRECATED Liveness Probe (`/health`)
 * Maintained for backward compatibility. Behaves like a simple liveness probe.
 * @deprecated Update infrastructure to use /livez and /readyz.
 */
httpApp.all('/health/*', logRequest, (c) => respondUncached(c, 200, { status: 'ok' }));

/**
 * Readiness Probe Configuration
 * Defines tunable thresholds for readiness checks.
 */

const eventLoopHistogramLiveness = monitorEventLoopDelay();
eventLoopHistogramLiveness.enable();

const eventLoopHistogramReadiness = monitorEventLoopDelay();
eventLoopHistogramReadiness.enable();

const READINESS_THRESHOLDS = {
	EVENT_LOOP_LAG_MS: Number.parseFloat(process.env.EVENT_LOOP_LAG_MS ?? '') || 70,
	HEAP_USAGE_PERCENT: Number.parseFloat(process.env.HEAP_USAGE_PERCENT ?? '') || 0.85, // 85%
} as const;

/**
 * Checks event loop lag using the provided histogram. Can optionally reset the histogram after reading.
 * @param histogram - The event loop histogram to use.
 * @returns The status and p99 lag.
 */
function checkEventLoopLag(histogram: ReturnType<typeof monitorEventLoopDelay>) {
	const lagInNs = histogram.percentile(99);
	const lagInMs = lagInNs / 1_000_000;

	histogram.reset();

	const lagValue = Number.parseFloat(lagInMs.toFixed(2));

	if (lagInMs > READINESS_THRESHOLDS.EVENT_LOOP_LAG_MS) {
		return { status: 'degraded', lagMs: lagValue };
	}
	return { status: 'ok', lagMs: lagValue };
}

/**
 * Checks heap memory usage against a configured threshold.
 * @returns The status and memory usage percentage.
 */
function checkMemoryUsage() {
	const { heap_size_limit, used_heap_size } = getHeapStatistics();
	const usageRatio = used_heap_size / heap_size_limit;
	const usageValue = Number.parseFloat((usageRatio * 100).toFixed(2));

	if (usageRatio > READINESS_THRESHOLDS.HEAP_USAGE_PERCENT) {
		return { status: 'degraded', percentile: usageValue };
	}
	return { status: 'ok', percentile: usageValue };
}

async function checkMongo() {
	try {
		await pingMongo();
		return { status: 'ok' };
	} catch (err) {
		return { status: 'degraded', error: err instanceof Error ? err.message : String(err) };
	}
}

/**
 * Performs the core health checks (memory, event loop) and returns the result.
 * @param shouldResetHistogram - Controls whether the event loop histogram is reset.
 */
async function performHealthChecks(histogram: ReturnType<typeof monitorEventLoopDelay>) {
	const checks = {
		memory: checkMemoryUsage(),
		eventLoop: checkEventLoopLag(histogram),
		mongo: await checkMongo(),
	};

	const isHealthy = checks.memory.status === 'ok' && checks.eventLoop.status === 'ok' && checks.mongo.status === 'ok';
	const statusCode: ContentfulStatusCode = isHealthy ? 200 : 503;

	const body = {
		status: isHealthy ? 'ok' : 'unavailable',
		checks,
	};

	return { statusCode, body, isHealthy };
}

/**
 * Liveness Probe (`/livez`)
 * Performs a non-destructive health check. A failure here indicates a pod is
 * unrecoverable and should be restarted.
 */
httpApp.all('/livez/*', logRequest, async (c) => {
	const { statusCode, body, isHealthy } = await performHealthChecks(eventLoopHistogramLiveness);

	if (!isHealthy) {
		SystemLogger.error({ msg: 'Liveness check failed', details: body });
	}

	return respondUncached(c, statusCode, body);
});

/**
 * Readiness Probe Endpoint (`/readyz`)
 * Performs a destructive health check, resetting the histogram for the next interval.
 * A failure tells the orchestrator to stop sending traffic to this instance.
 */
httpApp.all('/readyz/*', logRequest, async (c) => {
	const { statusCode, body, isHealthy } = await performHealthChecks(eventLoopHistogramReadiness);

	if (!isHealthy) {
		SystemLogger.warn({ msg: 'Readiness check failed', details: body });
	}

	return respondUncached(c, statusCode, body);
});
