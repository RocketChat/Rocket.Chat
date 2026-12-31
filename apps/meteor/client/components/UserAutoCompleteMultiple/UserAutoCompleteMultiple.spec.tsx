import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import UserAutoCompleteMultiple from './UserAutoCompleteMultiple';

const search = async (props: { federated?: boolean; xmpp?: boolean }, username: string, known: boolean) => {
	render(<UserAutoCompleteMultiple {...props} value={[]} onChange={jest.fn()} placeholder='Users' />, {
		wrapper: mockAppRoot()
			.withEndpoint('GET', '/v1/users.autocomplete', ({ selector }) => ({
				items: known && JSON.parse(selector).term === username ? [{ _id: 'id', username, name: 'Alice' } as any] : [],
			}))
			.build(),
	});
	await userEvent.type(screen.getByRole('combobox'), username);
	return screen.findAllByRole('option', { name: username.replace(/^@/, '') }, { timeout: 3000 });
};

it.each([
	['Matrix', { federated: true }, '@alice:matrix.test'],
	['XMPP', { xmpp: true }, 'alice@xmpp.test'],
])('lists a %s user the workspace knows once', async (_name, props, username) => {
	expect(await search(props, username, true)).toHaveLength(1);
});

it.each([
	['Matrix', { federated: true }, '@alice:matrix.test'],
	['XMPP', { xmpp: true }, 'alice@xmpp.test'],
])('offers a %s user the workspace does not know', async (_name, props, username) => {
	expect(await search(props, username, false)).toHaveLength(1);
});
