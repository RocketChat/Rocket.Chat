import { whenLoggedIn } from './loggedIn';
import { rejectWithErrorBody } from './rejectWithErrorBody';
import { sdk } from './SDKClient';

export const fetchFeatures = (): Promise<string[]> =>
	whenLoggedIn()
		.then(() => sdk.rest.get('/v1/licenses.info', {}).catch(rejectWithErrorBody))
		.then(({ license }) => license.activeModules);
