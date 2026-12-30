import { render, screen } from '@testing-library/react';

import { MarkupInteractionContext } from '../MarkupInteractionContext';
import UserMentionElement from './UserMentionElement';

const john = { _id: 'john-id', username: 'john', name: 'John Doe' };
const johnWithPeriod = { _id: 'john-period-id', username: 'john.', name: 'John Period' };

const renderMention = (mention: string, users = [john]) =>
	render(
		<MarkupInteractionContext.Provider
			value={{
				resolveUserMention: (mention) => users.find(({ username }) => username === mention),
				onUserMentionClick: () => () => undefined,
				showMentionSymbol: true,
			}}
		>
			<UserMentionElement mention={mention} />
		</MarkupInteractionContext.Provider>,
	);

it('keeps the period that ends the sentence out of the mention', () => {
	const { container } = renderMention('john.');

	expect(screen.getByRole('button')).toHaveTextContent(/^@john$/);
	expect(container).toHaveTextContent(/^@john\.$/);
});

it('keeps an ellipsis out of the mention', () => {
	const { container } = renderMention('john...');

	expect(screen.getByRole('button')).toHaveTextContent(/^@john$/);
	expect(container).toHaveTextContent(/^@john\.\.\.$/);
});

it('mentions the user whose username ends with the period when there is one', () => {
	renderMention('john.', [john, johnWithPeriod]);

	expect(screen.getByRole('button')).toHaveTextContent(/^@john\.$/);
});

it.each([
	['all.', '@all', 'Mentions_all_room_members'],
	['here.', '@here', 'Mentions_online_room_members'],
])('keeps the period out of the group mention %s', (mention, highlighted, title) => {
	const { container } = renderMention(mention);

	expect(screen.getByTitle(title).textContent).toBe(highlighted);
	expect(container.textContent).toBe(`${highlighted}.`);
});

it('renders the whole text of an unknown mention', () => {
	const { container } = renderMention('unknown.');

	expect(screen.queryByRole('button')).not.toBeInTheDocument();
	expect(container.textContent).toBe('@unknown.');
});
