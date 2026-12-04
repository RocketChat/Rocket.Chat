import type { IRoomSecurityLabels, SecurityLabelOptions } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import AbacSecurityLabelsManage from './AbacSecurityLabelsManage';
import { createFakeRoom } from '../../../../../tests/mocks/data';

const options: SecurityLabelOptions = {
	policyId: '1.2.3',
	policyName: 'NORTH SHIELD',
	classifications: [
		{ lacv: 2, name: 'RESTRICTED', marking: 'NS RESTRICTED', color: '#1565C0' },
		{ lacv: 4, name: 'SECRET', marking: 'NS SECRET', color: '#C62828' },
	],
	tags: [
		{
			tagSetId: '1.2.3.2',
			tagType: 'permissive',
			name: 'Releasable To',
			singleSelection: false,
			categories: [
				{ tagSetId: '1.2.3.2', tagType: 'permissive', lacv: '1001', name: 'NSO' },
				{ tagSetId: '1.2.3.2', tagType: 'permissive', lacv: '1002', name: 'PARTNERS' },
			],
		},
	],
};

const translations = {
	ABAC_Security_Labels: 'Security labels',
	ABAC_Classification: 'Classification',
	ABAC_No_Default: 'No default',
	ABAC_Composer_Shows: 'Composer shows',
	ABAC_Select_Label: 'Select label',
	Save: 'Save',
};

const renderManage = (securityLabels?: IRoomSecurityLabels) => {
	const save = jest.fn(async (_body: unknown) => null);
	const onSaved = jest.fn();
	const room = createFakeRoom({ _id: 'rid', t: 'p', securityLabels });

	render(<AbacSecurityLabelsManage room={room} onBack={jest.fn()} onClose={jest.fn()} onSaved={onSaved} />, {
		wrapper: mockAppRoot()
			.withTranslations('en', 'core', translations)
			.withEndpoint('GET', '/v1/abac/rooms/:rid/security-labels/options', () => ({ options }))
			.withEndpoint('POST', '/v1/abac/security-labels/describe', ({ label }) => ({
				valid: true,
				marking: { text: `NS ${label.classification}`, fgcolor: 'white', bgcolor: '#C62828' },
				portionMarking: { text: `NS-${label.classification}`, fgcolor: 'white', bgcolor: '#C62828' },
				details: { policyName: 'NORTH SHIELD', tags: [] },
			}))
			.withEndpoint('POST', '/v1/abac/rooms/:rid/security-labels', save)
			.build(),
	});

	return { save, onSaved };
};

const labelsSwitch = () => screen.findByRole('checkbox', { name: 'Security labels' });

describe('AbacSecurityLabelsManage', () => {
	it('keeps the default label closed while labels are off', async () => {
		renderManage();

		expect(await labelsSwitch()).not.toBeChecked();
		expect(screen.queryByText('Composer shows')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
	});

	it('turns labels on with a default label and previews it as the composer shows it', async () => {
		const { save, onSaved } = renderManage();

		await userEvent.click(await labelsSwitch());
		expect(screen.getByText('Select label')).toBeInTheDocument();

		await userEvent.click(screen.getByRole('combobox', { name: 'Classification' }));
		await userEvent.click(await screen.findByRole('option', { name: 'NS SECRET' }));
		expect(await screen.findByText('NS-4')).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Save' }));

		await waitFor(() =>
			expect(save).toHaveBeenCalledWith({ enabled: true, defaultLabel: { policyId: '1.2.3', classification: 4, categories: [] } }),
		);
		expect(onSaved).toHaveBeenCalled();
	});

	it('starts from the room default and drops it when labels are turned off', async () => {
		const { save } = renderManage({
			enabled: true,
			defaultLabel: { policyId: '1.2.3', classification: 2, categories: [{ tagSetId: '1.2.3.2', tagType: 'permissive', lacv: '1001' }] },
		});

		expect(await labelsSwitch()).toBeChecked();
		expect(await screen.findByText('NS-2')).toBeInTheDocument();
		expect(screen.getByText('NSO')).toBeInTheDocument();

		await userEvent.click(await labelsSwitch());
		await userEvent.click(screen.getByRole('button', { name: 'Save' }));

		await waitFor(() => expect(save).toHaveBeenCalledWith({ enabled: false }));
	});
});
