import type { ISetting } from '@rocket.chat/core-typings';

import { PublicCachedStore } from '../lib/cachedStores/CachedStore';
import { sdk } from '../lib/SDKClient';
import { PublicSettings } from '../stores';

/** Every server instance has the new license by then, as `useInvalidateLicense` also assumes. */
const LICENSE_SETTLE_MS = 5000;

class PublicSettingsCachedStore extends PublicCachedStore<ISetting> {
	constructor() {
		super({
			name: 'public-settings',
			eventType: 'notify-all',
			store: PublicSettings.useStore,
		});
	}

	/** Also syncs when the license changes, since that changes licensed settings without a record event. */
	protected override setupListener() {
		const records = super.setupListener();
		const license = sdk.stream('notify-all', ['license'], () => this.trySync(LICENSE_SETTLE_MS));

		return {
			...records,
			stop: () => {
				records.stop();
				license.stop();
			},
		};
	}
}

const instance = new PublicSettingsCachedStore();

export { instance as PublicSettingsCachedStore };
