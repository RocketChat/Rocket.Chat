import type { ISetting } from '@rocket.chat/core-typings';

import { createGlobalStore } from '../lib/cachedStores/createGlobalStore';
import { createDocumentMapStore } from '../lib/cachedStores/DocumentMapStore';

export const PublicSettings = createGlobalStore(createDocumentMapStore<ISetting>());

export const PrivateSettings = createGlobalStore(createDocumentMapStore<ISetting>());
