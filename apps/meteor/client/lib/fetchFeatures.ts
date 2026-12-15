import { whenLoggedIn } from './loggedIn';
import { sdk } from './SDKClient';

export const fetchFeatures = (): Promise<string[]> =>
	whenLoggedIn()
		.then(() => sdk.rest.get('/v1/licenses.info', {}))
		.then(({ license }) => license.activeModules);
