import type { IPermission } from '@rocket.chat/apps-engine/definition/permissions/IPermission.js';

import type { IAppStorageItem } from '../storage/index.js';
import { defaultPermissions } from './AppPermissions.js';

// An app installed without an explicit grant keeps the permissions apps had before the permission system existed.
export const getGrantedPermissions = (storageItem: IAppStorageItem): Array<IPermission> =>
	storageItem.permissionsGranted || defaultPermissions;
