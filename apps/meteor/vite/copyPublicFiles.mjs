// Ships `public/` next to the server bundle, where the server serves the client's files from.
import { cpSync } from 'node:fs';
import { basename, join } from 'node:path';

const [destination] = process.argv.slice(2);

cpSync(join(import.meta.dirname, '../public'), destination, {
	recursive: true,
	dereference: true,
	filter: (source) => !basename(source).startsWith('.'),
});
