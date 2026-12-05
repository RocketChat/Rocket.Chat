import type * as SWC from '@swc/core';
import type { Config } from 'jest';

export default {
	testEnvironment: 'node',
	errorOnDeprecated: true,

	transform: {
		'^.+\\.m?(t|j)sx?$': [
			'@swc/jest',
			{
				sourceMaps: true,
				jsc: {
					target: 'es2020',
					parser: {
						syntax: 'typescript',
						decorators: false,
						dynamicImport: true,
					},
				},
			} satisfies SWC.Config,
		],
	},
	moduleNameMapper: {
		// jest-resolve doesn't apply TypeScript's `.js` → `.ts` mapping for the explicit
		// extensions that `moduleResolution: nodenext` requires in the sources.
		'^(\\.{1,2}/.*)\\.js$': '$1',
	},
	transformIgnorePatterns: [
		'<rootDir>/node_modules/@babel',
		'<rootDir>/node_modules/@jest',
		'/node_modules/(?!@testing-library/|@faker-js/|query-string/|decode-uri-component/|filter-obj/|split-on-first/)',
	],
	moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node', 'mjs'],

	collectCoverage: true,
} satisfies Config;
