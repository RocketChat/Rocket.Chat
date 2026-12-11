import type { IRoom } from '@rocket.chat/core-typings';
import type { SelectOption } from '@rocket.chat/fuselage';
import { Select, ButtonGroup, Button } from '@rocket.chat/fuselage';
import { useStableCallback, useAutoFocus, useDebouncedCallback } from '@rocket.chat/fuselage-hooks';
import {
	VirtualizedScrollbars,
	ContextualbarHeader,
	ContextualbarIcon,
	ContextualbarTitle,
	ContextualbarClose,
	ContextualbarContent,
	ContextualbarFooter,
	ContextualbarEmptyContent,
	ContextualbarSkeletonContent,
	ContextualbarSection,
	ContextualbarDialog,
} from '@rocket.chat/ui-client';
import type { ChangeEvent, Dispatch, SetStateAction, SyntheticEvent } from 'react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Virtuoso } from 'react-virtuoso';

import TeamsChannelItem from './TeamsChannelItem';
import TeamsChannelsListWrapper from './TeamsChannelsListWrapper';
import ContextualbarListSummary from '../../../../components/ContextualbarListSummary';
import { FilterBar, FilterBarFilters, FilterBarSearch } from '../../../../components/FilterBar';
import InfiniteListAnchor from '../../../../components/InfiniteListAnchor';
import ListViewport from '../../../../components/ListViewport';

export type TeamsChannelsProps = {
	loading: boolean;
	channels: IRoom[];
	mainRoom: IRoom;
	text: string;
	type: 'all' | 'autoJoin';
	setText: (e: ChangeEvent<HTMLInputElement>) => void;
	setType: Dispatch<SetStateAction<'all' | 'autoJoin'>>;
	onClickClose: () => void;
	onClickAddExisting: false | ((e: SyntheticEvent) => void);
	onClickCreateNew: false | ((e: SyntheticEvent) => void);
	total: number;
	loadMoreItems: () => void;
	onClickView: (room: IRoom) => void;
	reload: () => void;
};

const TeamsChannels = ({
	loading,
	channels = [],
	mainRoom,
	text,
	type,
	setText,
	setType,
	onClickClose,
	onClickAddExisting,
	onClickCreateNew,
	total,
	loadMoreItems,
	onClickView,
	reload,
}: TeamsChannelsProps) => {
	const { t } = useTranslation();
	const inputRef = useAutoFocus<HTMLInputElement>(true);

	const options: SelectOption[] = useMemo(
		() => [
			['all', t('All')],
			['autoJoin', t('Team_Auto-join')],
		],
		[t],
	);

	const lm = useStableCallback(() => !loading && loadMoreItems());

	const loadMoreChannels = useDebouncedCallback(
		() => {
			if (channels.length >= total) {
				return;
			}

			lm();
		},
		300,
		[lm, channels],
	);

	return (
		<ContextualbarDialog>
			<ContextualbarHeader>
				<ContextualbarIcon name='hash' />
				<ContextualbarTitle>{t('Team_Channels')}</ContextualbarTitle>
				{onClickClose && <ContextualbarClose onClick={onClickClose} />}
			</ContextualbarHeader>
			<ContextualbarSection>
				<FilterBar compact>
					<FilterBarSearch placeholder={t('Search')} value={text} ref={inputRef} onChange={setText} />
					<FilterBarFilters>
						<Select aria-label={t('Filter')} onChange={(val) => setType(val)} value={type} options={options} />
					</FilterBarFilters>
				</FilterBar>
			</ContextualbarSection>
			<ContextualbarContent flush spaced={!loading}>
				{loading && <ContextualbarSkeletonContent />}
				{!loading && channels.length === 0 && <ContextualbarEmptyContent title={t('No_channels_in_team')} />}
				{!loading && channels.length > 0 && (
					<>
						<ContextualbarListSummary>{t('Showing_current_of_total', { current: channels.length, total })}</ContextualbarListSummary>
						<ListViewport>
							<VirtualizedScrollbars>
								<Virtuoso
									totalCount={total}
									data={channels}
									components={{
										Footer: () => <InfiniteListAnchor loadMore={loadMoreChannels} />,
										List: TeamsChannelsListWrapper,
									}}
									itemContent={(index, data) => (
										<TeamsChannelItem onClickView={onClickView} room={data} mainRoom={mainRoom} reload={reload} key={index} />
									)}
								/>
							</VirtualizedScrollbars>
						</ListViewport>
					</>
				)}
			</ContextualbarContent>
			{(onClickAddExisting || onClickCreateNew) && (
				<ContextualbarFooter>
					<ButtonGroup stretch='equal'>
						{onClickAddExisting && <Button onClick={onClickAddExisting}>{t('Team_Add_existing')}</Button>}
						{onClickCreateNew && <Button onClick={onClickCreateNew}>{t('Create_new')}</Button>}
					</ButtonGroup>
				</ContextualbarFooter>
			)}
		</ContextualbarDialog>
	);
};

export default TeamsChannels;
