import server from '@rocket.chat/jest-presets/server';
import type { Config } from 'jest';

export default {
	preset: server.preset,
	coveragePathIgnorePatterns: ['/node_modules/', '/packages/models/src/models/(?!BaseRaw|setUpdatedAt)'],
} satisfies Config;
