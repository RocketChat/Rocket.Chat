import type { AppEvents } from '../../AppsEngine';

export interface IListenerBridge {
	handleEvent(args: { event: AppEvents; payload: unknown[] }): Promise<unknown>;
}
