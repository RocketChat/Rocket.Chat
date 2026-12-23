import { isClientSafeError, ClientSafeError } from '@rocket.chat/core-services';
import { ejsonStringify, ejsonParse } from '@rocket.chat/tools';
import type Moleculer from 'moleculer';
import { Errors, Serializers, ServiceBroker } from 'moleculer';
import { pino } from 'pino';

import { MoleculerBroker } from './MoleculerBroker.js';

const {
	MS_NAMESPACE = '',
	TRANSPORTER = '',
	CACHE = 'Memory',
	// SERIALIZER = 'MsgPack',
	SERIALIZER = 'EJSON',
	MOLECULER_LOG_LEVEL = 'warn',
	BALANCE_STRATEGY = 'RoundRobin',
	BALANCE_PREFER_LOCAL = 'true',
	RETRY_FACTOR = '2',
	RETRY_MAX_DELAY = '1000',
	RETRY_DELAY = '100',
	RETRY_RETRIES = '5',
	RETRY_ENABLED = 'false',
	REQUEST_TIMEOUT = '60',
	HEARTBEAT_INTERVAL = '10',
	HEARTBEAT_TIMEOUT = '30',
	BULKHEAD_ENABLED = 'false',
	BULKHEAD_CONCURRENCY = '10',
	BULKHEAD_MAX_QUEUE_SIZE = '10000',
	MS_METRICS = 'false',
	MS_METRICS_PORT = '9458',
	SKIP_PROCESS_EVENT_REGISTRATION = 'false',
} = process.env;

const { Base } = Serializers;

export class CustomRegenerator extends Errors.Regenerator {
	override restoreCustomError(plainError: any): Error | undefined {
		const { message, error: code, reason, details, errorType, isClientSafe } = plainError;

		if (errorType === 'Meteor.Error') {
			const error = new ClientSafeError(code ?? message, reason, details);
			error.message = message;
			if (typeof isClientSafe !== 'undefined') {
				error.isClientSafe = isClientSafe;
			}
			return error;
		}

		return undefined;
	}

	override extractPlainError(err: Error | ClientSafeError): Errors.PlainMoleculerError {
		return {
			...super.extractPlainError(err),
			...(isClientSafeError(err) && {
				isClientSafe: err.isClientSafe,
				errorType: err.errorType,
				error: err.error,
				reason: err.reason,
				details: err.details,
			}),
		};
	}
}

class EJSONSerializer extends Base {
	override serialize(obj: any): Buffer {
		return Buffer.from(ejsonStringify(obj));
	}

	override deserialize(buf: Buffer): any {
		return ejsonParse(buf.toString());
	}
}

export function startBroker(options: Moleculer.BrokerOptions = {}): MoleculerBroker {
	const network = new ServiceBroker({
		namespace: MS_NAMESPACE,
		skipProcessEventRegistration: SKIP_PROCESS_EVENT_REGISTRATION === 'true',
		transporter: TRANSPORTER,
		metrics: {
			enabled: MS_METRICS === 'true',
			reporter: [
				{
					type: 'Prometheus',
					options: {
						port: MS_METRICS_PORT,
					},
				},
			],
		},
		cacher: CACHE,
		serializer: SERIALIZER === 'EJSON' ? new EJSONSerializer() : SERIALIZER,
		logger: {
			type: 'Pino',
			options: {
				level: MOLECULER_LOG_LEVEL,
				pino: {
					options: {
						timestamp: pino.stdTimeFunctions.isoTime,
						...(process.env.NODE_ENV !== 'production'
							? {
									transport: {
										target: 'pino-pretty',
										options: {
											colorize: true,
										},
									},
								}
							: {}),
					},
				},
			},
		},
		registry: {
			strategy: BALANCE_STRATEGY,
			preferLocal: BALANCE_PREFER_LOCAL !== 'false',
		},

		requestTimeout: parseInt(REQUEST_TIMEOUT) * 1000,
		retryPolicy: {
			enabled: RETRY_ENABLED === 'true',
			retries: parseInt(RETRY_RETRIES),
			delay: parseInt(RETRY_DELAY),
			maxDelay: parseInt(RETRY_MAX_DELAY),
			factor: parseInt(RETRY_FACTOR),
			check: (err: any): boolean => !!err?.retryable,
		},

		maxCallLevel: 100,
		heartbeatInterval: parseInt(HEARTBEAT_INTERVAL),
		heartbeatTimeout: parseInt(HEARTBEAT_TIMEOUT),

		// circuitBreaker: {
		// 	enabled: false,
		// 	threshold: 0.5,
		// 	windowTime: 60,
		// 	minRequestCount: 20,
		// 	halfOpenTime: 10 * 1000,
		// 	check: (err: any): boolean => err && err.code >= 500,
		// },

		bulkhead: {
			enabled: BULKHEAD_ENABLED === 'true',
			concurrency: parseInt(BULKHEAD_CONCURRENCY),
			maxQueueSize: parseInt(BULKHEAD_MAX_QUEUE_SIZE),
		},

		errorRegenerator: new CustomRegenerator(),
		started(): void {
			console.log('MoleculerBroker started successfully.');
		},
		...options,
	});

	return new MoleculerBroker(network);
}
