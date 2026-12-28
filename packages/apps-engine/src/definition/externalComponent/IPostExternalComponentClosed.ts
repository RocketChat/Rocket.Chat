import type { IHttp, IPersistence, IRead } from '../accessors';
import type { IExternalComponent } from './IExternalComponent';

/**
 * Handler called after an external component is closed.
 *
 * @deprecated Rocket.Chat 10.0 no longer displays external components (the Game Center was removed), so the web client no longer triggers this handler. It will be removed in a future major version.
 */
export interface IPostExternalComponentClosed {
	/**
	 * Method called after an external component is closed.
	 *
	 * @param externalComponent The external component which was closed
	 * @param read An accessor to the environment
	 * @param http An accessor to the outside world
	 */
	executePostExternalComponentClosed(
		externalComponent: IExternalComponent,
		read: IRead,
		http: IHttp,
		persistence: IPersistence,
	): Promise<void>;
}
