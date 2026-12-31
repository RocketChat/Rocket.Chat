import fs from 'node:fs';
import { mkdir } from 'node:fs/promises';

import { UploadFS } from './ufs';

export const ensureUploadTempDirectory = (): void => {
	const path = UploadFS.config.tmpDir;
	const mode = UploadFS.config.tmpDirPermissions;

	fs.stat(path, (err) => {
		if (err) {
			// Create the temp directory
			mkdir(path, { mode, recursive: true })
				.then(() => {
					console.log(`ufs: temp directory created at "${path}"`);
				})
				.catch((err) => {
					console.error(`ufs: cannot create temp directory at "${path}" (${err.message})`);
				});
		} else {
			// Set directory permissions
			fs.chmod(path, mode, (err) => {
				if (err) {
					console.error(`ufs: cannot set temp directory permissions ${mode} (${err.message})`);
				}
			});
		}
	});
};
