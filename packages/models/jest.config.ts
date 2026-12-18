import server from '@rocket.chat/jest-presets/server';
import type { Config } from 'jest';

export default {
	preset: server.preset,
	coveragePathIgnorePatterns: ['/node_modules/', '<rootDir>/src/models/'],
} satisfies Config;
