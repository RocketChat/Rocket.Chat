import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Absolute path of a file from the app's `private/` directory. Throws when the path leads outside it.

 */
export function resolvePrivateAsset(relativePath: string): string {
	const root = path.join(process.cwd(), 'private');
	const resolved = path.resolve(root, relativePath);

	if (!resolved.startsWith(`${root}${path.sep}`)) {
		throw new Error(`Private asset path leads outside private/: ${relativePath}`);
	}

	return resolved;
}

export function readPrivateAsset(relativePath: string): Promise<Buffer> {
	return readFile(resolvePrivateAsset(relativePath));
}

export function readPrivateAssetText(relativePath: string): Promise<string> {
	return readFile(resolvePrivateAsset(relativePath), 'utf8');
}
