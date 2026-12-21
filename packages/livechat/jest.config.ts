import client from '@rocket.chat/jest-presets/client';
import type { Config } from 'jest';

export default {
	preset: client.preset,
	testMatch: ['<rootDir>/src/**/*.spec.[jt]s?(x)'],
	// swc's ES5 output matches the shipped build (`var`, ES5 classes) but, unlike the loose Babel build, can extend the native `Emitter` class.
	transform: {
		'^.+\\.m?(t|j)sx?$': [
			'@swc/jest',
			{
				jsc: {
					target: 'es5',
					transform: { react: { runtime: 'automatic', importSource: 'preact' } },
					parser: { syntax: 'typescript', tsx: true },
				},
			},
		],
	},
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
