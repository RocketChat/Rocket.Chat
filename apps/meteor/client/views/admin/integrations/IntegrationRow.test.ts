import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import type { PropsWithChildren } from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import type { IntegrationRowProps } from './IntegrationRow';

let IntegrationRow: typeof import('./IntegrationRow').default;

const renderWithChannel = (channel: string | string[]) => {
	const integration = { _id: 'integration', name: 'Webhook', type: 'webhook-outgoing', channel } as IntegrationRowProps['integration'];
	return renderToStaticMarkup(createElement(IntegrationRow, { integration, isMobile: true, onClick: () => () => undefined }));
};

describe('IntegrationRow', () => {
	before(async () => {
		mock.module('@rocket.chat/fuselage', { exports: { Text: ({ children }: PropsWithChildren) => createElement('span', null, children) } });
		mock.module('@rocket.chat/ui-client', {
			exports: {
				GenericTableCell: ({ children }: PropsWithChildren) => createElement('td', null, children),
				GenericTableRow: ({ children }: PropsWithChildren) => createElement('tr', null, children),
				useFormatDateAndTime: () => () => '',
			},
		});
		({ default: IntegrationRow } = await import('./IntegrationRow'));
	});

	after(() => mock.restoreAll());

	it('renders a stored channel string without crashing the table', () => {
		assert.match(renderWithChannel('#general'), /<td><span>#general<\/span><\/td>/);
	});

	it('continues to render channel arrays as a comma-separated list', () => {
		assert.match(renderWithChannel(['#general', '#support']), /<td><span>#general, #support<\/span><\/td>/);
	});
});
