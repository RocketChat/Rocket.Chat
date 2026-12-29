const { createRequire, registerHooks } = require('node:module');
const { pathToFileURL } = require('node:url');

const tracing = pathToFileURL(require.resolve('@rocket.chat/tracing')).href;
const fromTracing = createRequire(require.resolve('@rocket.chat/tracing/package.json'));
const facade = pathToFileURL(__filename).href;
const constructors = new Map([
	['@opentelemetry/exporter-trace-otlp-grpc', 'OTLPTraceExporter'],
	['@opentelemetry/sdk-node', 'NodeSDK'],
	['@opentelemetry/sdk-trace-base', 'BatchSpanProcessor'],
]);

// Unit tests that start tracing should still construct the real SDK.
for (const [dependency, name] of constructors) {
	Object.defineProperty(exports, name, { enumerable: true, get: () => fromTracing(dependency)[name] });
}

registerHooks({
	resolve(specifier, context, nextResolve) {
		if (context.parentURL === tracing && constructors.has(specifier)) {
			return { url: facade, shortCircuit: true };
		}
		return nextResolve(specifier, context);
	},
});
