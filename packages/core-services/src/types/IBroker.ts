import type { EventSignatures } from '../events/Events';
import type { IServiceClass } from './ServiceClass';

export interface IBrokerNode {
	id: string;
	instanceID?: string;
	available: boolean;
	local?: boolean;
	// lastHeartbeatTime: 16,
	// config: {},
	// client: { type: 'nodejs', version: '0.14.10', langVersion: 'v12.18.3' },
	// metadata: {},
	// ipList: [ '192.168.0.100', '192.168.1.25' ],
	// port: 59989,
	// hostname: 'service.local-1',
	// udpAddress: null,
	// cpu: 25,
	// cpuSeq: 1,
	// seq: 3,
	// offlineSince: null
}

export type BaseMetricOptions = {
	type: string;
	name: string;
	description?: string;
	labelNames?: Array<string>;
	unit?: string;
	aggregator?: string;
	[key: string]: unknown;
};

export type CallingOptions = {
	nodeID?: string;
	// timeout?: number;
	// retries?: number;
	// fallbackResponse?: FallbackResponse | FallbackResponse[] | FallbackResponseHandler;
	// meta?: GenericObject;
	// parentSpan?: ContextParentSpan;
	// parentCtx?: Context;
	// requestID?: string;
	// tracking?: boolean;
	// paramsCloning?: boolean;
	// caller?: string;
};

export interface IServiceMetrics {
	register(opts: BaseMetricOptions): void;

	hasMetric(name: string): boolean;

	increment(name: string, labels?: Record<string, any>, value?: number, timestamp?: number): void;
	decrement(name: string, labels?: Record<string, any>, value?: number, timestamp?: number): void;
	set(name: string, value: any | null, labels?: Record<string, any>, timestamp?: number): void;
	observe(name: string, value: number, labels?: Record<string, any>, timestamp?: number): void;

	reset(name: string, labels?: Record<string, any>, timestamp?: number): void;
	resetAll(name: string, timestamp?: number): void;

	timer(name: string, labels?: Record<string, any>, timestamp?: number): () => number;
}

export interface IBroker {
	metrics?: IServiceMetrics;
	destroyService(service: IServiceClass): Promise<void>;
	createService(service: IServiceClass, serviceDependencies?: string[]): void;
	call(method: string, data: any, options?: CallingOptions): Promise<any>;
	broadcastToServices<T extends keyof EventSignatures>(
		services: string[],
		event: T,
		...args: Parameters<EventSignatures[T]>
	): Promise<void>;
	broadcast<T extends keyof EventSignatures>(event: T, ...args: Parameters<EventSignatures[T]>): Promise<void>;
	/** Awaits publication and reports failures to callers that need to retry. */
	broadcastAndWait<T extends keyof EventSignatures>(event: T, ...args: Parameters<EventSignatures[T]>): Promise<void>;
	broadcastLocal<T extends keyof EventSignatures>(event: T, ...args: Parameters<EventSignatures[T]>): Promise<void>;
	/** Delivers the event to one instance of each service that listens to it, rather than to every instance. */
	emitToOne<T extends keyof EventSignatures>(event: T, ...args: Parameters<EventSignatures[T]>): Promise<void>;
	nodeList(): Promise<IBrokerNode[]>;
	start(): Promise<void>;
}
