import type * as MessageParser from '@rocket.chat/message-parser';
import { render, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';

import Markup from '../Markup';
import { MarkupInteractionContext } from '../MarkupInteractionContext';

const tokens = (source: string, language = 'mermaid'): MessageParser.Root => [
	{
		type: 'CODE',
		language,
		value: source.split('\n').map((value) => ({ type: 'CODE_LINE', value: { type: 'PLAIN_TEXT', value } })),
	},
];

const renderMarkup = (source: string, language?: string) =>
	render(
		<Suspense fallback={null}>
			<Markup tokens={tokens(source, language)} />
		</Suspense>,
	);

it('draws a mermaid code block as an image', async () => {
	renderMarkup('flowchart LR\nA --> B');

	const image = await screen.findByRole('img', {}, { timeout: 15_000 });
	expect(image).toHaveAttribute('src', expect.stringMatching(/^data:image\/svg\+xml/));
	expect(image).toHaveAccessibleName('flowchart LR\nA --> B');
}, 20_000);

it('keeps the source of an invalid diagram', async () => {
	const { renderMermaid } = await import('./renderMermaid');
	await expect(renderMermaid('flowchart LR\nA --', 'default')).rejects.toThrow();

	renderMarkup('flowchart LR\nA --');

	await waitFor(() => expect(screen.getByRole('region')).toHaveTextContent('flowchart LR A --'));
	expect(screen.queryByRole('img')).not.toBeInTheDocument();
});

it('shows the source when a search highlights the message', async () => {
	render(
		<MarkupInteractionContext.Provider value={{ highlightRegex: () => /(flowchart)/ }}>
			<Suspense fallback={null}>
				<Markup tokens={tokens('flowchart LR\nA --> B')} />
			</Suspense>
		</MarkupInteractionContext.Provider>,
	);

	expect(await screen.findByText('flowchart')).toHaveClass('highlight-text');
	expect(screen.queryByRole('img')).not.toBeInTheDocument();
});

it('leaves other languages as code', async () => {
	renderMarkup('flowchart LR\nA --> B', 'text');

	expect(await screen.findByRole('region')).toBeInTheDocument();
	expect(screen.queryByRole('img')).not.toBeInTheDocument();
});
