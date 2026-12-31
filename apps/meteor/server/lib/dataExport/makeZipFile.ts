import { createWriteStream } from 'node:fs';

import archiver from 'archiver';

export const makeZipFile = (folderToZip: string, targetFile: string): Promise<void> => {
	return new Promise((resolve, reject) => {
		const output = createWriteStream(targetFile);

		const archive = archiver('zip');

		output.on('close', () => resolve());
		output.on('error', (error) => {
			archive.abort();
			reject(error);
		});

		archive.on('error', (error) => reject(error));

		archive.pipe(output);
		archive.directory(folderToZip, false);
		void archive.finalize().catch(reject);
	});
};
