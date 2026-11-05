import { MockedServerContext } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { messageParser } from '../surfaces/index.js';

it('renders the markdown of a markdown block', async () => {
	render(
		<MockedServerContext>
			{messageParser.render([{ type: 'markdown', text: '**Release notes**\n\n- faster search\n- [docs](https://docs.rocket.chat)' }])}
		</MockedServerContext>,
	);

	expect(await screen.findByText('Release notes')).toBeInTheDocument();
	expect(screen.getByText('faster search')).toBeInTheDocument();
	expect(screen.getByRole('link')).toHaveAttribute('href', 'https://docs.rocket.chat/');
});

it('renders the items of a list with a visible marker', async () => {
	render(<MockedServerContext>{messageParser.render([{ type: 'markdown', text: '- a\n- b' }])}</MockedServerContext>);

	expect(await screen.findAllByRole('listitem')).toHaveLength(2);
	const markers = screen.getAllByText('•');
	expect(markers).toHaveLength(2);
	markers.forEach((marker) => expect(marker).toHaveAttribute('aria-hidden', 'true'));
});

it('numbers the items of an ordered list', async () => {
	render(<MockedServerContext>{messageParser.render([{ type: 'markdown', text: '1. a\n2. b' }])}</MockedServerContext>);

	expect(await screen.findByText('1.')).toBeInTheDocument();
	expect(screen.getByText('2.')).toBeInTheDocument();
});
