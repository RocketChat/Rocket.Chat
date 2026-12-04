import type { Dispatch, HTMLAttributes, SetStateAction } from 'react';
import { useId, useMemo } from 'react';

import { Box } from '../Box';
import { Chevron } from '../Chevron';

export type ItemsPerPage = 25 | 50 | 100;

export type PaginationProps = {
	count: number;
	current?: number;
	divider?: boolean;
	itemsPerPage?: ItemsPerPage;
	itemsPerPageLabel?: (context: { count: number; current: number; itemsPerPage: ItemsPerPage }) => string;
	showingResultsLabel?: (context: { count: number; current: number; itemsPerPage: ItemsPerPage }) => string;
	onSetCurrent?: Dispatch<SetStateAction<number>>;
	onSetItemsPerPage?: Dispatch<SetStateAction<ItemsPerPage>>;
} & HTMLAttributes<HTMLElement>;

const defaultItemsPerPageLabel = () => 'Items per page:';

const defaultShowingResultsLabel = ({ count, current, itemsPerPage }: { count: number; current: number; itemsPerPage: ItemsPerPage }) =>
	`Showing results ${current + 1} - ${Math.min(current + itemsPerPage, count)} of ${count}`;

const itemsPerPageOptions = [25, 50, 100] as const;

const Pagination = ({
	count,
	current = 0,
	itemsPerPage = 25,
	itemsPerPageLabel = defaultItemsPerPageLabel,
	showingResultsLabel = defaultShowingResultsLabel,
	onSetItemsPerPage,
	onSetCurrent,
	divider,
	className,
	...props
}: PaginationProps) => {
	const paginationResultLabelId = useId();
	const itemsPerPageLabelId = useId();

	const hasItemsPerPageSelection = itemsPerPageOptions.length > 1;
	const currentPage = Math.floor(current / itemsPerPage);
	const pages = Math.ceil(count / itemsPerPage);
	const displayedPages = useMemo(() => {
		if (pages <= 7) {
			// 0 1 2 3 4 5 6
			return Array.from({ length: pages }, (_, i) => i);
		}

		if (currentPage < 5) {
			// 0 1 2 3 4 ... N
			return [0, 1, 2, 3, 4, '⋯', pages - 1];
		}

		if (currentPage > pages - 5) {
			// 0 ... N-4 N-3 N-2 N-1 N
			return [0, '⋯', pages - 5, pages - 4, pages - 3, pages - 2, pages - 1];
		}

		// 0 ... x-1 x x-2 ... N
		return [0, '⋯', currentPage - 1, currentPage, currentPage + 1, '⋯', pages - 1];
	}, [pages, currentPage]);

	const renderingContext = { count, pages, current, currentPage, itemsPerPage };

	const handleSetItemsPerPageLinkClick = (itemsPerPageOption: ItemsPerPage) => () => {
		onSetItemsPerPage?.(itemsPerPageOption);
	};

	const handleSetPageLinkClick = (page: number) => () => {
		onSetCurrent?.(page * itemsPerPage);
	};

	return (
		<Box
			className={['rcx-pagination', divider && 'rcx-pagination--divider', className]}
			aria-label='Pagination Navigation'
			{...props}
			is='nav'
		>
			{hasItemsPerPageSelection && (
				<Box className='rcx-pagination__left'>
					<Box is='span' className='rcx-pagination__label' id={itemsPerPageLabelId}>
						{itemsPerPageLabel(renderingContext)}
					</Box>
					<Box is='ol' className='rcx-pagination__list' aria-labelledby={itemsPerPageLabelId}>
						{itemsPerPageOptions.map((itemsPerPageOption) => (
							<Box is='li' key={itemsPerPageOption} className='rcx-pagination__list-item'>
								<Box
									is='button'
									className='rcx-pagination__link'
									tabIndex={itemsPerPage === itemsPerPageOption ? -1 : 0}
									disabled={itemsPerPage === itemsPerPageOption}
									aria-label={`Show ${itemsPerPageOption} items per page`}
									onClick={handleSetItemsPerPageLinkClick(itemsPerPageOption)}
								>
									{itemsPerPageOption}
								</Box>
							</Box>
						))}
					</Box>
				</Box>
			)}
			<Box className='rcx-pagination__right'>
				<Box is='span' className='rcx-pagination__label' id={paginationResultLabelId}>
					{showingResultsLabel(renderingContext)}
				</Box>
				<Box is='ol' className='rcx-pagination__list' aria-labelledby={paginationResultLabelId}>
					<Box is='li' className='rcx-pagination__list-item'>
						<Box
							is='button'
							className='rcx-pagination__back'
							disabled={currentPage === 0}
							aria-label='Previous page'
							onClick={handleSetPageLinkClick(currentPage - 1)}
						>
							<Chevron left size='x16' />
						</Box>
					</Box>
					{displayedPages.map((page, i) => (
						<Box is='li' key={i} className='rcx-pagination__list-item'>
							{page === '⋯' ? (
								'⋯'
							) : (
								<Box
									is='button'
									className='rcx-pagination__link'
									disabled={currentPage === page}
									aria-label={`Page ${Number(page) + 1}`}
									onClick={handleSetPageLinkClick(Number(page))}
								>
									{Number(page) + 1}
								</Box>
							)}
						</Box>
					))}
					<Box is='li' className='rcx-pagination__list-item'>
						<Box
							is='button'
							className='rcx-pagination__forward'
							disabled={currentPage === pages - 1}
							aria-label='Next page'
							onClick={handleSetPageLinkClick(currentPage + 1)}
						>
							<Chevron right size='x16' />
						</Box>
					</Box>
				</Box>
			</Box>
		</Box>
	);
};

export default Pagination;
