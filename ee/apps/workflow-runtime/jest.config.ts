import server from '@rocket.chat/jest-presets/server';
import type { Config } from 'jest';

export default {
	preset: server.preset,
	testMatch: ['<rootDir>/src/**/*.spec.(ts|js|mjs)'],
	// Mastra requires these packages from CommonJS, and they ship ES modules that Jest must compile
	transformIgnorePatterns: [],
} satisfies Config;
