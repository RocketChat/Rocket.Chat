import Stream from 'node:stream';

import { asyncLocalStorage, getInstanceMethods } from '@rocket.chat/core-services';
import type { CallingOptions, IBroker, IBrokerNode, IServiceMetrics, IServiceClass, EventSignatures } from '@rocket.chat/core-services';
import { injectCurrentContext, tracerSpan } from '@rocket.chat/tracing';
import type { ServiceBroker, Context, ServiceSchema } from 'moleculer';

import { EnterpriseCheck } from './EnterpriseCheck';

const events: { [k: string]: string } = {
	onNodeConnected: '$node.connected',
	onNodeUpdated: '$node.updated',
	onNodeDisconnected: '$node.disconnected',
};

// A connection that drops without a close leaves a round trip unanswered
const ROUND_TRIP_TIMEOUT_MS = 5000;

const lifecycle: { [k: string]: string } = {
	created: 'created',
	started: 'started',
	stopped: 'stopped',
};

export class MoleculerBroker implements IBroker {
	private broker: ServiceBroker;

	private started: Promise<boolean> = Promise.resolve(false);

	private defaultDependencies = ['settings', 'license'];

	metrics: IServiceMetrics;

	constructor(broker: ServiceBroker) {
		this.broker = broker;

		this.metrics = broker.metrics;
	}

	async call(method: string, data: any, options?: CallingOptions): Promise<any> {
		if (!(await this.started)) {
			return;
		}

		const context = asyncLocalStorage.getStore();

		const stream = data?.[0]?.streamParam;
		const isStreamingCall = !!stream;

		if (context?.ctx) {
			return context.ctx.call(method, isStreamingCall ? stream : data, {
				...options,
				...(isStreamingCall && { meta: { ...((options as any)?.meta || {}), details: data[0].details } }),
			});
		}

		const services: { name: string }[] = await this.broker.call('$node.services', {
			onlyAvailable: true,
		});

		if (!services.find((service) => service.name === method.split('.')[0])) {
			return new Error('method-not-available');
		}

		return this.broker.call(method, isStreamingCall ? stream : data, {
			...options,
			meta: {
				optl: injectCurrentContext(),
				...(isStreamingCall && { details: data?.[0]?.details }),
			},
		});
	}

	async destroyService(instance: IServiceClass): Promise<void> {
		const name = instance.getName();
		if (!name) {
			return;
		}
		await this.broker.destroyService(name);
		instance.removeAllListeners();
	}

	createService(instance: IServiceClass, serviceDependencies: string[] = []): void {
		const methods = getInstanceMethods(instance);

		const serviceInstance = instance as unknown as Record<string, (...args: unknown[]) => unknown>;

		const name = instance.getName();
		if (!name) {
			return;
		}

		const instanceEvents = instance.getEvents();
		if (!instanceEvents && !methods.length) {
			return;
		}

		const dependencies = [...serviceDependencies, ...(name === 'settings' ? [] : this.defaultDependencies)].filter(
			(dependency) => dependency !== name,
		);

		const service: ServiceSchema = {
			name,
			actions: {},
			mixins: !instance.isInternal() ? [EnterpriseCheck] : [],
			...(dependencies.length ? { dependencies } : {}),
			events: instanceEvents.reduce<Record<string, (ctx: Context) => void>>((map, { eventName }) => {
				map[eventName] = /^\$/.test(eventName)
					? (ctx: Context): void => {
							// internal events params are not an array
							instance.emit(eventName, ctx.params as Parameters<EventSignatures[typeof eventName]>);
						}
					: (ctx: Context): void => {
							instance.emit(eventName, ...(ctx.params as Parameters<EventSignatures[typeof eventName]>));
						};
				return map;
			}, {}),
		};

		if (!service.events || !service.actions) {
			return;
		}

		for (const method of methods) {
			if (method.match(/^on[A-Z]/)) {
				const handler: (...args: unknown[]) => void = serviceInstance[method].bind(serviceInstance);
				service.events[events[method]] = handler;
				continue;
			}

			if (lifecycle[method]) {
				service[method] = (): void => {
					asyncLocalStorage.run(
						{
							id: '',
							nodeID: this.broker.nodeID,
							requestID: null,
							broker: this,
						},
						serviceInstance[method].bind(serviceInstance),
					);
				};
				continue;
			}

			service.actions[method] = async (ctx: Context<[], { optl?: unknown; details?: unknown }>): Promise<any> => {
				const isStreamingCall = Stream.isReadable(ctx.params as any);
				const params = isStreamingCall ? [{ streamParam: ctx.params, details: ctx.meta?.details }] : ctx.params;

				return tracerSpan(
					`action ${name}:${method}${isStreamingCall ? ' (streaming)' : ''}`,
					{},
					() => {
						return asyncLocalStorage.run(
							{
								id: ctx.id,
								nodeID: ctx.nodeID,
								requestID: ctx.requestID,
								broker: this,
								ctx,
							},
							() => serviceInstance[method](...params),
						);
					},
					ctx.meta?.optl,
				);
			};
		}

		this.broker.createService(service);
	}

	private logFailedEvent(event: string) {
		return (error: unknown): void => this.broker.logger.error(`Failed to send event ${event}`, error);
	}

	async broadcast<T extends keyof EventSignatures>(event: T, ...args: Parameters<EventSignatures[T]>): Promise<void> {
		return this.broker.broadcast(event, args).catch(this.logFailedEvent(event));
	}

	async broadcastLocal<T extends keyof EventSignatures>(event: T, ...args: Parameters<EventSignatures[T]>): Promise<void> {
		void this.broker.broadcastLocal(event, args).catch(this.logFailedEvent(event));
	}

	async emitToOne<T extends keyof EventSignatures>(event: T, ...args: Parameters<EventSignatures[T]>): Promise<void> {
		return this.broker.emit(event, args).catch(this.logFailedEvent(event));
	}

	async broadcastToServices<T extends keyof EventSignatures>(
		services: string[],
		event: T,
		...args: Parameters<EventSignatures[T]>
	): Promise<void> {
		void this.broker.broadcast(event, args, services).catch(this.logFailedEvent(event));
	}

	async nodeList(): Promise<IBrokerNode[]> {
		return this.broker.call('$node.list');
	}

	/** Tells whether messages can reach other nodes now. A broker without a transporter has no connection to lose. */
	async isTransporterConnected(): Promise<boolean> {
		const tx = this.broker.transit?.tx as { connected: boolean; client?: { rtt?: () => Promise<number> } } | undefined;
		if (!tx) {
			return true;
		}

		if (!tx.connected) {
			return false;
		}

		// The NATS transporter stays "connected" while its client reconnects, so only a round trip tells
		const { client } = tx;
		if (!client?.rtt) {
			return true;
		}

		let timeout: NodeJS.Timeout | undefined;

		try {
			await Promise.race([
				client.rtt(),
				new Promise((_resolve, reject) => {
					timeout = setTimeout(reject, ROUND_TRIP_TIMEOUT_MS);
				}),
			]);

			return true;
		} catch {
			return false;
		} finally {
			clearTimeout(timeout);
		}
	}

	async start(): Promise<void> {
		try {
			// We have to set this before calling `.start` as some services might call another service (settings, likely) as part of
			// their `started` lifecycle method. `.call` bails out early (and silently) if `started` is false, returning undefined
			// which can affect the service startup.
			this.started = Promise.resolve(true);

			await this.broker.start();
		} catch (e) {
			this.started = Promise.resolve(false);
			throw e;
		}
	}
}
