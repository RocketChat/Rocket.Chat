import semver from 'semver';

import { Info } from '../../rocketchat.info';
import type { DeprecationLoggerNextPlannedVersion } from './deprecationWarningLogger';

export const shouldBreakInVersion = (version: DeprecationLoggerNextPlannedVersion) =>
	semver.gte(semver.coerce(Info.version) ?? Info.version, version);
