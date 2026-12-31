import { isAbsolute } from 'node:path';

import { defineConfig } from 'rolldown';

export default defineConfig({
	input: 'src/index.ts',
	tsconfig: 'tsconfig.build.json',
	platform: 'neutral',
	transform: { target: 'es2024' },
	external: (id, importer) => Boolean(importer) && !id.startsWith('.') && !id.startsWith('\0') && !isAbsolute(id),
	output: {
		file: 'dist/index.js',
		format: 'esm',
		minify: true,
		sourcemap: true,
	},
});
