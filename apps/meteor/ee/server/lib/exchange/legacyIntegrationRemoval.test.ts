import { describe, it } from 'node:test';

import { expect } from 'expect';
import semver from 'semver';

import { version } from '../../../../package.json';

const REMOVED_IN = '10.0.0';

describe('the legacy Outlook integration', () => {
	it(`is still shipping, and OS2S-51 was meant to have taken it out before ${REMOVED_IN}`, () => {
		expect(semver.major(version)).toBeLessThan(semver.major(REMOVED_IN));
	});
});
