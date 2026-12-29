import type { IExternalComponent } from '../externalComponent';

/**
 * This accessor provides a method for registering external
 * components. This is provided during the initialization of your App.
 *
 * @deprecated Rocket.Chat 10.0 no longer displays external components (the Game Center was removed), so registering one has no visible effect. This API will be removed in a future major version.
 */
export interface IExternalComponentsExtend {
	/**
	 * Register an external component to the system.
	 * If you call this method twice and the component
	 * has the same name as before, the first one will be
	 * overwritten as the names provided **must** be unique.
	 *
	 * @param externalComponent the external component to be registered
	 * @deprecated Rocket.Chat 10.0 no longer displays external components (the Game Center was removed), so registering one has no visible effect. This API will be removed in a future major version.
	 */
	register(externalComponent: IExternalComponent): Promise<void>;
}
