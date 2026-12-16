import { isAbsolute, resolve } from 'node:path';

import { defineConfig } from 'vite';

// The React Native build: one module per source file, each `.native` sibling chosen over its web twin, every package left to the app's Metro
export default defineConfig({
	// Tamagui's config picks its native tokens by this variable, which no React Native bundler sets
	define: { 'process.env.TAMAGUI_TARGET': JSON.stringify('native') },
	resolve: {
		extensions: ['.native.tsx', '.native.ts', '.tsx', '.ts', '.mjs', '.js', '.json'],
	},
	build: {
		outDir: 'dist/native',
		emptyOutDir: false,
		minify: false,
		sourcemap: true,
		lib: {
			entry: resolve(import.meta.dirname, 'src/index.native.ts'),
			formats: ['es'],
		},
		rollupOptions: {
			external: (id) => !id.startsWith('.') && !id.startsWith('\0') && !isAbsolute(id),
			output: {
				preserveModules: true,
				preserveModulesRoot: 'src',
				entryFileNames: '[name].js',
			},
		},
	},
});
