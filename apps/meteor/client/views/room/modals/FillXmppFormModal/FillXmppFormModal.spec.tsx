import type { IXmppFormField } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import FillXmppFormModal from './FillXmppFormModal';
import { toSubmittedValues } from './submittedValues';

const fields: IXmppFormField[] = [
	{ var: 'unit', label: 'Reporting unit', type: 'text-single', required: true, regex: '[A-Z0-9-]+' },
	{ var: 'strength', label: 'Personnel strength', type: 'number', required: false, min: '0', max: '100' },
	{ var: 'casualties', label: 'Casualties to report', type: 'boolean', required: false },
	{ var: 'remarks', label: 'Remarks', type: 'text-multi', required: false },
];

const sitrep = { _id: 'f1', title: 'SITREP (test)', description: 'Situation report', fields };
const room = { _id: 'ops' };

const renderModal = (submit: jest.Mock, forms = [sitrep]) => {
	const onClose = jest.fn();
	render(<FillXmppFormModal room={room} forms={forms} onClose={onClose} />, {
		wrapper: mockAppRoot()
			.withTranslations('en', 'core', { Send: 'Send', Cancel: 'Cancel', XMPP_Form_Value_Pattern: 'Wrong format' })
			.withEndpoint('POST', '/v1/xmpp/forms.submit', submit)
			.withQueryClient(new QueryClient({ defaultOptions: { queries: { retry: false } } }))
			.build(),
	});
	return { onClose };
};

describe('FillXmppFormModal (fmn-spiral-6 pubsub-forms R9)', () => {
	it('shows the form title, its instructions and each field under its label', async () => {
		renderModal(jest.fn());

		expect(await screen.findByText('SITREP (test)')).toBeInTheDocument();
		expect(screen.getByText('Situation report')).toBeInTheDocument();
		expect(screen.getByRole('textbox', { name: /Reporting unit/ })).toBeInTheDocument();
		expect(screen.getByRole('checkbox', { name: 'Casualties to report' })).toBeInTheDocument();
	});

	it('sends the values the form takes, and closes', async () => {
		const submit = jest.fn(async () => ({ mid: 'm1' }));
		const { onClose } = renderModal(submit);

		await userEvent.type(screen.getByRole('textbox', { name: /Reporting unit/ }), '1-BN');
		await userEvent.type(screen.getByRole('textbox', { name: /Remarks/ }), 'Quiet{enter}No contact');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(submit).toHaveBeenCalledWith({
			formId: 'f1',
			values: { unit: ['1-BN'], strength: [], casualties: ['0'], remarks: ['Quiet', 'No contact'] },
		});
	});

	it('keeps a form whose answers break its rules from being sent', async () => {
		const submit = jest.fn();
		renderModal(submit);

		await userEvent.type(screen.getByRole('textbox', { name: /Reporting unit/ }), 'first battalion');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		expect(await screen.findByText('Wrong format')).toBeInTheDocument();
		expect(submit).not.toHaveBeenCalled();
	});
});

describe('toSubmittedValues (fmn-spiral-6 pubsub-forms R9)', () => {
	it('sends XEP-0004 values: 1 or 0 for a box, the options picked, lines of a text, a date and time in UTC', () => {
		const values = toSubmittedValues(
			[
				{ var: 'ok', type: 'boolean' },
				{ var: 'needs', type: 'list-multi' },
				{ var: 'remarks', type: 'text-multi' },
				{ var: 'dtg', type: 'datetime' },
				{ var: 'unit', type: 'text-single' },
			],
			[true, ['fuel'], 'a\nb', '2026-12-07T10:00', '  '],
		);

		expect(values).toEqual({
			ok: ['1'],
			needs: ['fuel'],
			remarks: ['a', 'b'],
			dtg: [new Date('2026-12-07T10:00').toISOString()],
			unit: [],
		});
	});
});
