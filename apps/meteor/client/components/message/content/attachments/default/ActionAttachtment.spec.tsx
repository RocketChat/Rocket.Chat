import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { ActionAttachment } from './ActionAttachtment';

const mockUiKitAttachmentBlock = jest.fn();

jest.mock('../../../uikit/UiKitAttachmentBlock', () => ({
	__esModule: true,
	default: (props: unknown) => {
		mockUiKitAttachmentBlock(props);
		return <div data-testid='uikit-block' />;
	},
}));

const location = { rid: 'room-id', mid: 'message-id', attachmentIndex: 2 };
const sendButton = { type: 'button', text: 'Send', msg: 'hello', msg_in_chat_window: true } as const;

const renderActions = (props: Parameters<typeof ActionAttachment>[0]) =>
	render(<ActionAttachment {...props} />, { wrapper: mockAppRoot().build() });

describe('ActionAttachment', () => {
	beforeEach(() => {
		mockUiKitAttachmentBlock.mockClear();
	});

	it('should render the buttons as a UiKit block of the message, named by the attachment index', () => {
		renderActions({ actions: [sendButton], location });

		expect(screen.getByTestId('uikit-block')).toBeInTheDocument();
		expect(mockUiKitAttachmentBlock).toHaveBeenCalledWith(
			expect.objectContaining({
				rid: 'room-id',
				mid: 'message-id',
				blocks: [expect.objectContaining({ type: 'actions', blockId: '2' })],
			}),
		);
	});

	it('should keep the legacy buttons for an attachment with an image button', () => {
		renderActions({
			actions: [sendButton, { type: 'button', text: 'Pic', image_url: 'https://example.com/a.png', msg: 'x', msg_in_chat_window: true }],
			location,
		});

		expect(screen.queryByTestId('uikit-block')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
		expect(screen.getByRole('img')).toBeInTheDocument();
	});

	it('should keep the legacy buttons when the position of the attachment in the message is not known', () => {
		renderActions({ actions: [sendButton] });

		expect(screen.queryByTestId('uikit-block')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
	});

	it('should render nothing when no action is visible', () => {
		const { container } = renderActions({ actions: [{ type: 'button', text: 'Hidden' }], location });

		expect(container).toBeEmptyDOMElement();
	});
});
