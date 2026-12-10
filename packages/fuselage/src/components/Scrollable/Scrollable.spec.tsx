import { fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';

import Scrollable from './Scrollable.js';
import { render } from '../../testing.js';
import { Box } from '../Box/index.js';
import { CardBody } from '../Card/index.js';
import { CardGroup } from '../CardGroup/index.js';
import { GridItem } from '../Grid/index.js';
import { Tile } from '../Tile/index.js';

describe('Scrollabe Component', () => {
	it('makes its child scrollable', () => {
		render(
			<Scrollable>
				<Box data-testid='content' />
			</Scrollable>,
		);

		// The stylesheet that scrolls it is not loaded in jsdom; the Overflow characterization reads the style in a browser
		expect(screen.getByTestId('content')).toHaveClass('rcx-scrollable', 'rcx-scrollable--both');
	});
});

describe('Scrollable around a frame that replaced a Box', () => {
	it.each([
		['CardBody', (children: ReactElement) => <CardBody data-testid='content'>{children}</CardBody>],
		['CardGroup', (children: ReactElement) => <CardGroup data-testid='content'>{children}</CardGroup>],
		['GridItem', (children: ReactElement) => <GridItem data-testid='content'>{children}</GridItem>],
		[
			'a Box rendering Tile',
			(children: ReactElement) => (
				<Box is={Tile} data-testid='content'>
					{children}
				</Box>
			),
		],
	])('%s scrolls itself, not the Box inside it', (_name, renderContent) => {
		const onScrollContent = jest.fn();
		render(<Scrollable onScrollContent={onScrollContent}>{renderContent(<Box data-testid='inner' />)}</Scrollable>);

		expect(screen.getByTestId('content')).toHaveClass('rcx-scrollable');
		expect(screen.getByTestId('inner')).not.toHaveClass('rcx-scrollable');
		fireEvent.scroll(screen.getByTestId('content'));
		expect(onScrollContent).toHaveBeenCalled();
	});
});
