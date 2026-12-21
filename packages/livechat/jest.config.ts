import client from '@rocket.chat/jest-presets/client';
import type { Config } from 'jest';

export default {
	preset: client.preset,
	testMatch: ['<rootDir>/src/**/*.spec.[jt]s?(x)'],
	// Transpile with the same babel.config.js the webpack build uses, so tests run the code that ships.
	transform: { '^.+\\.m?(t|j)sx?$': 'babel-jest' },
	moduleNameMapper: {
		'\\.scss$': 'identity-obj-proxy',
		'^react$': 'preact/compat',
		'^react/jsx-runtime$': 'preact/jsx-runtime',
		'^react-dom$': 'preact/compat',
	},
	// Without this, jsdom's `browser` condition resolves preact to its ESM build, which Jest cannot require.
	testEnvironmentOptions: { customExportConditions: ['node', 'node-addons'] },
	collectCoverage: false,
} satisfies Config;
