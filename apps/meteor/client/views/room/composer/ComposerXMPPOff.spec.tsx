import type { LicenseModule } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { createFakeLicenseInfo } from '../../../../tests/mocks/data';
import ComposerXMPPOff from './ComposerXMPPOff';

const appRoot = (activeModules: LicenseModule[]) =>
	mockAppRoot()
		.withJohnDoe()
		.withTranslations('en', 'core', { XMPP_Room_read_only_disabled: 'turned-off', XMPP_Room_read_only_license: 'not-licensed' })
		.withEndpoint('GET', '/v1/licenses.info', () => ({ license: createFakeLicenseInfo({ activeModules }) }))
		.build();

describe('ComposerXMPPOff (configuration-and-lifecycle R16)', () => {
	it('gives no reason until the license is known', async () => {
		render(<ComposerXMPPOff />, { wrapper: appRoot(['federation']) });

		expect(screen.queryByText('turned-off')).not.toBeInTheDocument();
		expect(await screen.findByText('not-licensed')).toBeInTheDocument();
	});

	it('gives the license as the reason when it lacks the module, even with `federation`', async () => {
		render(<ComposerXMPPOff />, { wrapper: appRoot(['federation']) });

		expect(await screen.findByText('not-licensed')).toBeInTheDocument();
	});

	it('gives the setting as the reason when the license has the module', async () => {
		render(<ComposerXMPPOff />, { wrapper: appRoot(['xmpp-federation']) });

		expect(await screen.findByText('turned-off')).toBeInTheDocument();
	});
});
