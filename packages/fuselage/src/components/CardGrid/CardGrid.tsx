import type { ReactNode } from 'react';
import { Children, isValidElement, useMemo } from 'react';

import CardGridItem from './CardGridItem';
import { prependClassName } from '../../helpers/prependClassName';
import Grid, { type GridProps } from '../Grid/Grid';
import type { GridBreakpoint } from '../Grid/Grid.contract';
import { CardGridLayoutContext } from '../Grid/GridContext';
import GridItem, { type GridItemProps } from '../Grid/GridItem';

export type CardGridProps = Omit<GridProps, 'children' | GridBreakpoint> & {
	children: ReactNode;
	breakpoints?: GridItemProps;
	/** Minimum height of each row in pixels, gutters included. */
	minRowHeight?: number;
};

/**
 * Lays out cards on a `Grid`, each in a cell of the columns `breakpoints` gives, spaced by a gutter of its own.
 */
const CardGrid = ({ children, breakpoints, minRowHeight, className, ...props }: CardGridProps) => {
	const layout = useMemo(() => ({ minRowHeight }), [minRowHeight]);

	return (
		<CardGridLayoutContext.Provider value={layout}>
			<Grid {...props} className={prependClassName(className, 'rcx-card-grid')}>
				{Children.map(children, (child) => {
					if (child == null || typeof child === 'boolean') {
						return null;
					}

					if (isValidElement(child) && child.type === CardGridItem) {
						return child;
					}

					return (
						<GridItem className='rcx-card-grid__item' {...breakpoints}>
							{child}
						</GridItem>
					);
				})}
			</Grid>
		</CardGridLayoutContext.Provider>
	);
};

export default CardGrid;
