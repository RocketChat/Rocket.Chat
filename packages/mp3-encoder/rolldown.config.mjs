import { defineConfig } from 'rolldown';

export default defineConfig({
	input: 'src/index.ts',
	tsconfig: 'tsconfig.build.json',
	output: {
		file: 'dist/index.js',
		format: 'iife',
		sourcemap: true,
	},
});
