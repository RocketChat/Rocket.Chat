import { Item, ItemContent, ItemLink, ItemTitle, Message } from '@rocket.chat/fuselage';
import { render, screen } from '@testing-library/react';

import { expectListKeyboard } from '../../tests/mocks/utils/listContract';
import { isMessageRow, messageRowSelector } from '../hooks/useMessageRowListNavigation';
import ListRow from './ListRow';
import NavigableList from './NavigableList';

const names = ['General', 'Design', 'Engineering'];

describe('NavigableList', () => {
	it('moves between the items with the arrow keys by default', async () => {
		render(
			<>
				<NavigableList aria-label='Channels'>
					{names.map((name) => (
						<ListRow key={name}>
							<Item>
								<ItemContent>
									<ItemTitle>
										<ItemLink href='#'>{name}</ItemLink>
									</ItemTitle>
								</ItemContent>
							</Item>
						</ListRow>
					))}
				</NavigableList>
				<button type='button'>after</button>
			</>,
		);

		await expectListKeyboard(screen.getByRole('list'), screen.getByRole('link', { name: 'General' }));
	});

	it('moves between the messages with the arrow keys when it takes the model of message rows', async () => {
		render(
			<>
				<NavigableList aria-label='Messages' isItem={isMessageRow} rowSelector={messageRowSelector}>
					{names.map((name) => (
						<ListRow key={name}>
							<Message tabIndex={0} data-testid='message-row'>
								<a href={`#${name}`}>{name}</a>
							</Message>
						</ListRow>
					))}
				</NavigableList>
				<button type='button'>after</button>
			</>,
		);

		await expectListKeyboard(screen.getByRole('list'), screen.getAllByTestId('message-row')[0]);
	});
});
