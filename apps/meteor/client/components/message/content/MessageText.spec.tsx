import type { IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { createFakeMessage } from '../../../../tests/mocks/data';
import type { MessageWithMdEnforced } from '../../../lib/parseMessageTextToAstMarkdown';
import MessageText from './MessageText';

jest.mock('../MessageContentBody', () => ({ __esModule: true, default: ({ msg }: { msg?: string }) => <p>{msg}</p> }));
jest.mock('./Attachments', () => ({ __esModule: true, default: () => <p>quote</p> }));

const renderText = (overrides: Partial<IMessage>, quotes: NonNullable<IMessage['attachments']> = []) => {
	const message = createFakeMessage(overrides);
	const normalizedMessage = {
		...message,
		md: [{ type: 'PARAGRAPH', value: [{ type: 'PLAIN_TEXT', value: 'hello' }] }],
		mdSource: 'hello',
	} as MessageWithMdEnforced;

	render(<MessageText message={message} normalizedMessage={normalizedMessage} quotes={quotes} />, { wrapper: mockAppRoot().build() });
};

describe('MessageText', () => {
	it('shows the text of a message that is not encrypted', () => {
		renderText({ t: undefined });

		expect(screen.getByText('hello')).toBeInTheDocument();
		expect(screen.queryByText('E2E_message_encrypted_placeholder')).not.toBeInTheDocument();
	});

	it('shows a placeholder instead of the text until an encrypted message is decrypted', () => {
		renderText({ t: 'e2e', e2e: 'pending' });

		expect(screen.getByText('E2E_message_encrypted_placeholder')).toBeInTheDocument();
		expect(screen.queryByText('hello')).not.toBeInTheDocument();
	});

	it('shows the text of an encrypted message once decrypted', () => {
		renderText({ t: 'e2e', e2e: 'done' });

		expect(screen.getByText('hello')).toBeInTheDocument();
		expect(screen.queryByText('E2E_message_encrypted_placeholder')).not.toBeInTheDocument();
	});

	it('leaves the text to the blocks of a message that has them, and keeps its quotes', () => {
		renderText({ t: undefined, blocks: [{ type: 'divider' }] }, [{ text: 'quoted', message_link: 'https://example.com' }]);

		expect(screen.getByText('quote')).toBeInTheDocument();
		expect(screen.queryByText('hello')).not.toBeInTheDocument();
	});
});
