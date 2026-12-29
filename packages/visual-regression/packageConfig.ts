import fs from 'fs';
import path from 'path';

/** The `visualRegression` field of the consuming package's `package.json`. Every key is optional. */
export type VisualRegressionConfig = {
	/** Only stories with this tag are compared; without it, every story is, unless it opts out with `no-visual-regression`. */
	tag?: string;
	/** Where the baselines live, relative to the package. */
	snapshotDir?: string;
	/** The time `Date` reports in every story, as an ISO string, so stories that show dates render the same on every run. */
	fixedTime?: string;
	/** Wait for the network to go idle before the screenshot, for stories that load data after their first render. */
	waitForNetworkIdle?: boolean;
};

export const packageDir = process.env.PACKAGE_DIR ?? process.cwd();

const readConfig = (): VisualRegressionConfig => {
	const manifest = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf-8')) as {
		visualRegression?: VisualRegressionConfig;
	};
	return manifest.visualRegression ?? {};
};

export const config = readConfig();

export const snapshotDir = path.join(packageDir, config.snapshotDir ?? 'test/snapshots');
