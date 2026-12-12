import type { CallingOptions, IBroker, IBrokerNode } from './IBroker';
import type { IServiceClass } from './ServiceClass';
import type { EventSignatures } from '../events/Events';

export interface IApiService {
	setBroker(broker: IBroker): void;

	destroyService(instance: IServiceClass): Promise<void>;

	registerService(instance: IServiceClass): void;

	call(method: string, data?: unknown, options?: CallingOptions): Promise<any>;

	broadcast<T extends keyof EventSignatures>(event: T, ...args: Parameters<EventSignatures[T]>): Promise<void>;

	/** Rejects on send failure. A successful send does not confirm delivery. */
	broadcastOrThrow<T extends keyof EventSignatures>(event: T, ...args: Parameters<EventSignatures[T]>): Promise<void>;

	broadcastToServices<T extends keyof EventSignatures>(
		services: string[],
		event: T,
		...args: Parameters<EventSignatures[T]>
	): Promise<void>;

	broadcastLocal<T extends keyof EventSignatures>(event: T, ...args: Parameters<EventSignatures[T]>): Promise<void>;

	/** Delivers the event to one instance of each service that listens to it, rather than to every instance. */
	emitToOne<T extends keyof EventSignatures>(event: T, ...args: Parameters<EventSignatures[T]>): Promise<void>;

	nodeList(): Promise<IBrokerNode[]>;
}
