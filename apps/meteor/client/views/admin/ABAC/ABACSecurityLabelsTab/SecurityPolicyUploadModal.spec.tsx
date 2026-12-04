import type { AbacSecurityPolicyCheck } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import SecurityPolicyUploadModal from './SecurityPolicyUploadModal';

const xml = '<SPIF/>';
const file = new File([xml], 'north-shield.spif', { type: 'application/xml' });

const validCheck: AbacSecurityPolicyCheck = {
	ok: true,
	summary: { id: '1.2.3', name: 'NORTH SHIELD', version: '3', classifications: 2, tagSets: 1, categories: 1, markings: 2 },
	description: {
		classifications: [
			{ lacv: 1, name: 'UNCLASSIFIED', marking: 'NS UNCLASSIFIED', shortMarking: 'NS-U', color: 'green' },
			{ lacv: 4, name: 'SECRET', marking: 'NS SECRET', shortMarking: 'NS-S', color: 'red' },
		],
		categories: [{ name: 'Releasable To', tagType: 'permissive', values: 16 }],
		markingLanguages: ['en'],
		markingForms: ['full', 'short'],
	},
	warnings: [],
};

const renderModal = ({
	check = validCheck,
	attributesTotal = 0,
	maxSizeKb = 1024,
	replacing = false,
}: { check?: AbacSecurityPolicyCheck; attributesTotal?: number; maxSizeKb?: number; replacing?: boolean } = {}) => {
	const checkEndpoint = jest.fn(async () => check);
	const activateEndpoint = jest.fn(async () => ({ summary: validCheck.ok ? validCheck.summary : ({} as never), removedValues: [] }));
	const onClose = jest.fn();

	render(<SecurityPolicyUploadModal file={file} replacing={replacing} onClose={onClose} />, {
		wrapper: mockAppRoot()
			.withSetting('ABAC_Security_Labels_Max_SPIF_Size', maxSizeKb)
			.withEndpoint('POST', '/v1/abac/security-policy.check', checkEndpoint)
			.withEndpoint('POST', '/v1/abac/security-policy', activateEndpoint)
			.withEndpoint('GET', '/v1/abac/attributes', async () => ({ attributes: [], offset: 0, count: 0, total: attributesTotal }))
			.build(),
	});

	return { checkEndpoint, activateEndpoint, onClose };
};

describe('SecurityPolicyUploadModal', () => {
	it('shows what a valid policy holds and activates it with its file name', async () => {
		const { checkEndpoint, activateEndpoint, onClose } = renderModal();

		expect(await screen.findByText('NORTH SHIELD')).toBeInTheDocument();
		expect(screen.getByText('1.2.3')).toBeInTheDocument();
		expect(screen.getByText('2. NS SECRET (NS-S)')).toBeInTheDocument();
		expect(checkEndpoint).toHaveBeenCalledWith({ xml });

		await userEvent.click(screen.getByRole('button', { name: 'ABAC_Security_Policy_Activate' }));

		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(activateEndpoint).toHaveBeenCalledWith({ xml, fileName: 'north-shield.spif' });
	});

	it('asks for confirmation before replacing local attributes', async () => {
		const { activateEndpoint, onClose } = renderModal({ attributesTotal: 3 });

		expect(await screen.findByText('NORTH SHIELD')).toBeInTheDocument();
		await userEvent.click(await screen.findByRole('button', { name: 'Next' }));

		expect(screen.getByText('ABAC_Security_Policy_Activate_Confirmation')).toBeInTheDocument();
		expect(activateEndpoint).not.toHaveBeenCalled();

		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		expect(await screen.findByText('NORTH SHIELD')).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		await userEvent.click(screen.getByRole('button', { name: 'ABAC_Security_Policy_Activate' }));

		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(activateEndpoint).toHaveBeenCalledTimes(1);
	});

	it('does not ask for confirmation when it replaces an active policy', async () => {
		renderModal({ attributesTotal: 3, replacing: true });

		expect(await screen.findByText('NORTH SHIELD')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'ABAC_Security_Policy_Activate' })).toBeInTheDocument();
	});

	it('explains why a file is not a SPIF and offers another file', async () => {
		const { activateEndpoint } = renderModal({
			check: { ok: false, error: { code: 'not-xml', message: 'Unexpected end of input', line: 42 } },
		});

		expect(await screen.findByText('ABAC_Security_Policy_Invalid_At_Line')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'ABAC_Security_Policy_Choose_Another_File' })).toBeInTheDocument();
		expect(activateEndpoint).not.toHaveBeenCalled();
	});

	it('refuses a file over the size limit without sending it', async () => {
		const { checkEndpoint } = renderModal({ maxSizeKb: 0 });

		expect(await screen.findByText('ABAC_Security_Policy_Too_Large')).toBeInTheDocument();
		expect(checkEndpoint).not.toHaveBeenCalled();
	});
});
