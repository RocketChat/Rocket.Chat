import { setRootUrl } from '../lib/rootUrl';
import type { ICachedSettings } from '../settings/CachedSettings';

export function configureBoilerplate(settings: ICachedSettings): void {
	settings.watch<string>('Site_Url', (value) => {
		if (value == null || value.trim() === '') {
			return;
		}
		setRootUrl(value);
	});
}
