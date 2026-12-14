import { createCoverageMap } from 'istanbul-lib-coverage';
import type { FileCoverageData } from 'istanbul-lib-coverage';

type FileCoverage = FileCoverageData & { hash?: string; bT?: FileCoverageData['b'] };
type Counters = Pick<FileCoverage, 's' | 'f' | 'b' | 'bT'> & { hash: string };

declare global {
	interface Window {
		__coverage__?: Record<string, FileCoverage>;
		collectIstanbulCoverage: (json: string) => Promise<void>;
		flushIstanbulCoverage: () => Promise<void> | undefined;
	}
}

// Keep navigation snapshots small once the worker has the source maps for this build.
export function installCoverage(knownHashes: string[]) {
	const known = new Set(knownHashes);
	window.flushIstanbulCoverage = () => {
		if (!window.__coverage__) {
			return;
		}
		const files = Object.values(window.__coverage__).map((file) => {
			const { hash, s, f, b, bT } = file;
			return hash && known.has(hash) ? { hash, s, f, b, bT } : file;
		});
		return window.collectIstanbulCoverage(JSON.stringify(files));
	};
	window.addEventListener('beforeunload', window.flushIstanbulCoverage);
}

export class WorkerCoverage {
	readonly map = createCoverageMap({});

	private readonly templates = new Map<string, FileCoverage>();

	get knownHashes() {
		return Array.from(this.templates.keys());
	}

	collect(json: string) {
		for (const file of JSON.parse(json) as (FileCoverage | Counters)[]) {
			if ('path' in file) {
				if (file.hash) {
					this.templates.set(file.hash, file);
				}
				this.map.addFileCoverage({ ...file });
				continue;
			}
			const template = this.templates.get(file.hash);
			if (!template) {
				throw new Error('Missing Istanbul coverage metadata');
			}
			this.map.addFileCoverage({ ...template, ...file });
		}
	}
}
