import type { IPermission } from '@rocket.chat/core-typings';

import { createGlobalStore } from '../lib/cachedStores/createGlobalStore';
import { createDocumentMapStore } from '../lib/cachedStores/DocumentMapStore';

/** @deprecated prefer fetching data from the REST API, listening to changes via streamer events, and storing the state in a Tanstack Query */
export const Permissions = createGlobalStore(createDocumentMapStore<IPermission>());
