import { setRootUrl } from '../lib/rootUrl';
import type { ICachedSettings } from '../settings/CachedSettings';

export function configureBoilerplate(settings: ICachedSettings): void {
	settings.watch<string>('Site_Url', (value) => {
		if (value == null || value.trim() === '') {
			return;
		}
		let host = value.replace(/\/$/, '');
		const match = value.match(/([^/]+\/{2}[^/]+)(\/.+)/);
		if (match != null) {
			host = match[1];
		}
		setRootUrl(value);

		process.env.MOBILE_ROOT_URL = host;
		process.env.MOBILE_DDP_URL = host;
	});
}
