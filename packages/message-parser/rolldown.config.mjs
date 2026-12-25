import peggy from 'peggy';
import { defineConfig } from 'rolldown';

export default defineConfig({
	input: 'src/index.ts',
	tsconfig: 'tsconfig.build.json',
	resolve: {
		extensionAlias: { '.js': ['.ts', '.js'] },
	},
	transform: { target: 'es2020' },
	plugins: [
		{
			name: 'peggy',
			transform: {
				filter: { id: /\.pegjs$/ },
				handler: (code) => ({ code: peggy.generate(code, { output: 'source', format: 'es' }), moduleType: 'js' }),
			},
		},
	],
	output: {
		file: 'dist/messageParser.js',
		format: 'esm',
		minify: true,
	},
});
