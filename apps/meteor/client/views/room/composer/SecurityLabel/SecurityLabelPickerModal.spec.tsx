import type { ISecurityLabel, SecurityLabelOptions } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import SecurityLabelPickerModal from './SecurityLabelPickerModal';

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

const restricted: ISecurityLabel = { policyId: '1.2.3', classification: 2, categories: [] };

const translations = {
	ABAC_Security_Label: 'Security label',
	ABAC_Classification: 'Classification',
	Reset: 'Reset',
	Done: 'Done',
};

const renderPicker = (props: { label?: ISecurityLabel; defaultLabel?: ISecurityLabel } = {}) => {
	const onDone = jest.fn();
	render(<SecurityLabelPickerModal options={options} onDone={onDone} onClose={jest.fn()} {...props} />, {
		wrapper: mockAppRoot().withTranslations('en', 'core', translations).build(),
	});
	return { onDone };
};

describe('SecurityLabelPickerModal', () => {
	it('waits for a classification before a label can be picked', async () => {
		renderPicker();

		expect(await screen.findByRole('button', { name: 'Done' })).toBeDisabled();
		expect(screen.getByLabelText('Releasable To')).toBeDisabled();
	});

	it('offers the highest classification first, and picks the label composed', async () => {
		const { onDone } = renderPicker();

		await userEvent.click(screen.getByRole('combobox', { name: 'Classification' }));
		const offered = await screen.findAllByRole('option');
		expect(offered.map((option) => option.textContent)).toEqual(['NS SECRET', 'NS RESTRICTED']);

		await userEvent.click(screen.getByRole('option', { name: 'NS SECRET' }));
		await userEvent.click(screen.getByRole('button', { name: 'Done' }));

		expect(onDone).toHaveBeenCalledWith({ policyId: '1.2.3', classification: 4, categories: [] });
	});

	it('goes back to the default label on Reset', async () => {
		const { onDone } = renderPicker({ label: { ...restricted, classification: 4 }, defaultLabel: restricted });

		await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
		await userEvent.click(screen.getByRole('button', { name: 'Done' }));

		expect(onDone).toHaveBeenCalledWith(undefined);
	});
});
