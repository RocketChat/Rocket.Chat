import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/** Puts the livechat widget where the server serves its files, and its page where the server reads it from. */
export const copyLivechatWidget = (appRoot) => {
	const dist = join(appRoot, '../../packages/livechat/dist');
	const files = join(appRoot, '_public/livechat');
	rmSync(files, { recursive: true, force: true });
	// The maps stay in packages/livechat/dist; in the image they would only take space.
	cpSync(dist, files, { recursive: true, filter: (src) => !src.endsWith('.map') });
	mkdirSync(join(appRoot, 'private/livechat'), { recursive: true });
	cpSync(join(dist, 'index.html'), join(appRoot, 'private/livechat/index.html'));
};
