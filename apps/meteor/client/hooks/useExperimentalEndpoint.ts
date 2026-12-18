import type { Serialized } from '@rocket.chat/core-typings';
import type { ExperimentalEndpoints } from '@rocket.chat/rest-typings';
import { useEndpoint } from '@rocket.chat/ui-contexts';

type ExperimentalParams<
	TPath extends keyof ExperimentalEndpoints,
	TMethod extends keyof ExperimentalEndpoints[TPath],
> = ExperimentalEndpoints[TPath][TMethod] extends (params: infer P) => any ? P : never;

type ExperimentalResult<
	TPath extends keyof ExperimentalEndpoints,
	TMethod extends keyof ExperimentalEndpoints[TPath],
> = ExperimentalEndpoints[TPath][TMethod] extends (...args: any) => infer R ? Serialized<R> : never;

/**
 * Like `useEndpoint`, but typed against `ExperimentalEndpoints` instead of the stable `Endpoints` union.
 * Delegates to `useEndpoint` at runtime (same memoisation, same SDK call) and re-narrows the return type.
 */
export function useExperimentalEndpoint<
	TPath extends keyof ExperimentalEndpoints,
	TMethod extends keyof ExperimentalEndpoints[TPath] & string,
>(method: TMethod, path: TPath): (params: ExperimentalParams<TPath, TMethod>) => Promise<ExperimentalResult<TPath, TMethod>> {
	return (
		useEndpoint as unknown as (
			method: TMethod,
			path: TPath,
		) => (params: ExperimentalParams<TPath, TMethod>) => Promise<ExperimentalResult<TPath, TMethod>>
	)(method, path);
}
