import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import XmppFormsTable from './XmppFormsTable';

const form = {
	_id: 'f1',
	slug: 'sitrep-test',
	title: 'SITREP (test)',
	rid: 'ops',
	roomName: 'Operations',
	fields: [],
	version: 3,
	node: 'fdp/template/rc.tld/sitrep-test',
	subscribers: 2,
	updatedAt: '2026-12-07T10:00:00.000Z',
	updatedBy: { _id: 'admin-id', username: 'admin' },
};

const renderTable = (getForms: jest.Mock, onAdd = jest.fn()) => {
	render(<XmppFormsTable onAdd={onAdd} />, {
		wrapper: mockAppRoot()
			.withTranslations('en', 'core', { XMPP_Form_Version_By: 'Version {{version}} by {{username}}' })
			.withEndpoint('GET', '/v1/xmpp/forms.list', getForms)
			.withQueryClient(new QueryClient({ defaultOptions: { queries: { retry: false } } }))
			.build(),
	});
	return { onAdd };
};

describe('XmppFormsTable (fmn-spiral-6 pubsub-forms R11)', () => {
	it('lists each form with its node, its room, its subscribers and its version', async () => {
		renderTable(jest.fn(async () => ({ forms: [form], count: 1, offset: 0, total: 1 })));

		expect(await screen.findByText('SITREP (test)')).toBeInTheDocument();
		expect(screen.getByText('fdp/template/rc.tld/sitrep-test')).toBeInTheDocument();
		expect(screen.getByRole('cell', { name: 'Operations' })).toBeInTheDocument();
		expect(screen.getByRole('cell', { name: '2' })).toBeInTheDocument();
		expect(screen.getByText('Version 3 by admin')).toBeInTheDocument();
	});

	it('offers to publish a form when there is none', async () => {
		const { onAdd } = renderTable(jest.fn(async () => ({ forms: [], count: 0, offset: 0, total: 0 })));

		expect(await screen.findByText('XMPP_Forms_Empty')).toBeInTheDocument();
		await userEvent.click(screen.getAllByRole('button', { name: 'XMPP_Form_Add' })[0]);

		expect(onAdd).toHaveBeenCalled();
	});
});
