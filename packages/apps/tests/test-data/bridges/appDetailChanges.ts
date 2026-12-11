import type { ISetting } from '@rocket.chat/apps-engine/definition/settings';
import type { AppLogStoragePolicy } from '@rocket.chat/core-typings';

import { AppDetailChangesBridge } from '../../../src/server/bridges';

export class TestsAppDetailChangesBridge extends AppDetailChangesBridge {
	public onAppSettingsChange(appId: string, setting: ISetting): void {}

	public onAppLogStoragePolicyChange(appId: string, policy: AppLogStoragePolicy): void {}
}
