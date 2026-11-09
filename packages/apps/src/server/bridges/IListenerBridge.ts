import type { AppEvents } from '../../AppsEngine.js';

export interface IListenerBridge {
	handleEvent(args: { event: AppEvents; payload: unknown[] }): Promise<unknown>;
}
