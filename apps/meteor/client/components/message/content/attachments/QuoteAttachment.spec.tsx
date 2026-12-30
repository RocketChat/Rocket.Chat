import type { MessageQuoteAttachment } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { QuoteAttachment } from './QuoteAttachment';

const fileAttachment = {
	type: 'file',
	title: 'report.pdf',
	title_link: '/file-upload/file-id/report.pdf',
	title_link_download: true,
	format: 'PDF',
};

const quote = (overrides: Partial<MessageQuoteAttachment>): MessageQuoteAttachment => ({
	author_name: 'alice',
	author_icon: '/avatar/alice',
	message_link: 'http://localhost:3000/channel/general?msg=forwarded',
	text: '',
	...overrides,
});

const renderQuote = (attachment: MessageQuoteAttachment) =>
	render(<QuoteAttachment attachment={attachment} />, { wrapper: mockAppRoot().build() });

describe('QuoteAttachment', () => {
	it('should render the quoted text before the quoted file, as the original message does', () => {
		const { container } = renderQuote(quote({ text: 'Quarterly numbers', attachments: [fileAttachment] }));

		expect(container).toHaveTextContent(/Quarterly numbers.*report\.pdf/);
	});

	it('should render a nested quote before the text, and the text before the file', () => {
		const { container } = renderQuote(
			quote({
				text: 'Replying with the file',
				attachments: [
					quote({
						author_name: 'bob',
						message_link: 'http://localhost:3000/channel/general?msg=original',
						text: 'Can you send the report?',
					}),
					fileAttachment,
				],
			}),
		);

		expect(container).toHaveTextContent(/Can you send the report\?.*Replying with the file.*report\.pdf/);
	});

	it('should render only the text of a quote with no author, avatar or link', () => {
		renderQuote(quote({ author_name: '', author_icon: '', message_link: '', text: 'Unavailable' }));

		expect(screen.getByRole('blockquote')).toHaveTextContent(/^Unavailable$/);
		expect(screen.queryByRole('link')).not.toBeInTheDocument();
		expect(screen.queryByRole('figure')).not.toBeInTheDocument();
	});

	it('should render the quoted text alone when the quote has no attachments', () => {
		renderQuote(quote({ text: 'Just text' }));

		expect(screen.getByText('Just text')).toBeInTheDocument();
		expect(screen.queryByText('report.pdf')).not.toBeInTheDocument();
	});
});
