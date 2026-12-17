export type FileCoverage = {
	hash?: string;
	path: string;
	statementMap: unknown;
	fnMap: unknown;
	branchMap: unknown;
	inputSourceMap?: unknown;
};

declare global {
	interface Window {
		__coverage__?: Record<string, FileCoverage>;
		collectIstanbulCoverage: (coverageJSON: string) => Promise<void>;
		flushIstanbulCoverage: () => Promise<void> | undefined;
	}
}

// Istanbul's file hash covers the source maps and counter layout, but not the hits for this page.
export function installCoverage(knownHashes: string[]) {
	const known = new Set(knownHashes);
	window.flushIstanbulCoverage = () => {
		if (!window.__coverage__) {
			return;
		}

		const snapshot = Object.fromEntries(
			Object.entries(window.__coverage__).map(([path, file]) => {
				if (!file.hash || !known.has(file.hash)) {
					return [path, file];
				}
				const { statementMap, fnMap, branchMap, inputSourceMap, ...counters } = file;
				return [path, counters];
			}),
		);
		return window.collectIstanbulCoverage(JSON.stringify(snapshot));
	};
	window.addEventListener('beforeunload', window.flushIstanbulCoverage);
}

export function restoreCoverage(json: string, files: Map<string, FileCoverage>): string {
	const snapshot: Record<string, FileCoverage> = JSON.parse(json);
	for (const [path, file] of Object.entries(snapshot)) {
		if (!file.hash) {
			continue;
		}
		if (file.statementMap) {
			const { hash, path: source, statementMap, fnMap, branchMap, inputSourceMap } = file;
			files.set(hash, { hash, path: source, statementMap, fnMap, branchMap, inputSourceMap });
			continue;
		}
		const cached = files.get(file.hash);
		if (!cached || cached.path !== file.path) {
			throw new Error(`Missing Istanbul metadata for ${path}`);
		}
		snapshot[path] = { ...cached, ...file };
	}
	return JSON.stringify(snapshot);
}
