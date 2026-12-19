import { Button, MessageDivider } from '@rocket.chat/fuselage';
import { useMergedRefs, useStableCallback } from '@rocket.chat/fuselage-hooks';
import { isSameDay } from 'date-fns/isSameDay';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { UIEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Virtuoso } from 'react-virtuoso';

import ListRow from '../../../../../components/ListRow';
import ListViewport from '../../../../../components/ListViewport';
import { useFormatDate } from '../../../../../hooks/useFormatDate';
import { useOnElementResize } from '../../../../../hooks/useOnElementResize';
import type { SearchListHit } from '../../../../../lib/e2eeSearch/serverSearchHits';
import LocalSearchResultListFooter from '../layout/LocalSearchResultListFooter';
import LocalMessageSearchHitWithData from './LocalMessageSearchHitWithData';
import LocalMessageSearchResultsListWrapper from './LocalMessageSearchResultsListWrapper';

export type LocalMessageSearchResultsProps = {
	id: string;
	hits: SearchListHit[];
	showUserAvatar: boolean;
	/** Called when the user scrolls to the end of the list, or when the list does not fill its space: more hits may exist. */
	onEndReached?: () => void;
	/** True while the next page loads, so the load-more button keeps its place and its focus. */
	loadingMore?: boolean;
};

/** How close to the end of the list, in pixels, the next hits start to load. */
const END_REACHED_THRESHOLD = 200;

const isAtEnd = (element: HTMLElement) => element.scrollTop + element.clientHeight >= element.scrollHeight - END_REACHED_THRESHOLD;

const LocalMessageSearchResults = ({ id, hits, showUserAvatar, onEndReached, loadingMore = false }: LocalMessageSearchResultsProps) => {
	const { t } = useTranslation();
	const formatDate = useFormatDate();
	const listRef = useRef<HTMLElement>(null);

	const canLoadMore = !!onEndReached;
	const loadMore = useStableCallback(() => onEndReached?.());
	/** The hit count at the last load that the list started by itself. */
	const autoLoadedAt = useRef<number | undefined>(undefined);
	/** The hit count at which the list stopped loading by itself: the user loads more with a button. */
	const [stalledAt, setStalledAt] = useState<number>();

	// A page that does not fill the panel cannot scroll, so the next one loads at once. The check runs once Virtuoso measured
	// the rows, or the panel resized, so it never reads the height of a list that is still ahead of its hits.
	const loadIfAtEnd = useStableCallback(() => {
		const list = listRef.current;
		if (!canLoadMore || !list || !isAtEnd(list)) return;
		if (autoLoadedAt.current === hits.length) return;
		autoLoadedAt.current = hits.length;
		loadMore();
	});

	// Virtuoso reports a height only when it changes, so a list whose rows did not change reports nothing: an empty list,
	// or one that can load again with the same hits. Its rows are measured already, so the check runs at once.
	const isEmpty = hits.length === 0;
	useEffect(() => {
		loadIfAtEnd();
	}, [canLoadMore, isEmpty, loadIfAtEnd]);

	// The last load added no hit, as when the server page held only encrypted messages: more can still exist.
	useEffect(() => {
		const list = listRef.current;
		if (canLoadMore && list && isAtEnd(list) && autoLoadedAt.current === hits.length) setStalledAt(hits.length);
	}, [hits.length, canLoadMore]);

	const resizeRef = useOnElementResize(loadIfAtEnd);
	const mergedScrollerRef = useMergedRefs(listRef, resizeRef);
	const scrollerRef = useCallback(
		(scroller: HTMLElement | Window | null) => mergedScrollerRef(scroller instanceof HTMLElement ? scroller : null),
		[mergedScrollerRef],
	);

	const handleScroll = (event: UIEvent<HTMLElement>) => {
		if (!onEndReached || !isAtEnd(event.currentTarget)) return;
		autoLoadedAt.current = hits.length;
		onEndReached();
	};

	return (
		<>
			<ListViewport id={id}>
				<Virtuoso
					style={{ height: '100%', width: '100%' }}
					data={hits}
					overscan={25}
					computeItemKey={(_, hit) => hit.id}
					totalListHeightChanged={loadIfAtEnd}
					tabIndex={-1}
					scrollerRef={scrollerRef}
					onScroll={handleScroll}
					components={{ List: LocalMessageSearchResultsListWrapper, Item: ListRow }}
					itemContent={(index, hit) => (
						<>
							{/* The date format can hold a time, so the divider compares calendar days, not the formatted text. */}
							{(index === 0 || !isSameDay(hit.ts, hits[index - 1].ts)) && <MessageDivider>{formatDate(hit.ts)}</MessageDivider>}
							<LocalMessageSearchHitWithData hit={hit} showUserAvatar={showUserAvatar} />
						</>
					)}
				/>
			</ListViewport>
			{stalledAt === hits.length && (onEndReached || loadingMore) && (
				<LocalSearchResultListFooter>
					{/* Not disabled while a page loads: a browser takes the focus away from a disabled button. */}
					<Button size='small' variant='secondary' onClick={onEndReached}>
						{t('Load_more')}
					</Button>
				</LocalSearchResultListFooter>
			)}
		</>
	);
};

export default LocalMessageSearchResults;
