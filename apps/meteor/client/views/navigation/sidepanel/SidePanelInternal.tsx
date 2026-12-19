import { IconButton, Sidepanel, SidepanelHeader, SidepanelHeaderTitle, SidepanelListItem, ToggleSwitch } from '@rocket.chat/fuselage';
import { VirtualizedScrollbars } from '@rocket.chat/ui-client';
import { useLayout } from '@rocket.chat/ui-contexts';
import { useId, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { Virtuoso } from 'react-virtuoso';

import { useOpenedRoom } from '../../../lib/RoomManager';
import { useIsRoomFilter, type AllGroupsKeys } from '../contexts/RoomsNavigationContext';
import { usePreventDefault } from '../sidebar/hooks/usePreventDefault';
import SidePanelBody from './layout/SidePanelBody';
import SidePanelHeaderSwitch from './layout/SidePanelHeaderSwitch';
import SidePanelHeaderTitleGroup from './layout/SidePanelHeaderTitleGroup';
import SidepanelListWrapper from './SidepanelListWrapper';
import SidePanelNoResults from './SidePanelNoResults';

type SidePanelProps<R = any> = {
	title: string;
	currentTab: AllGroupsKeys;
	unreadOnly: boolean;
	toggleUnreadOnly: () => void;
	rooms: R[];
	ItemContentComponent: ComponentType<{
		room: R;
		openedRoom: ReturnType<typeof useOpenedRoom>;
		isRoomFilter: boolean;
	}>;
};

const SidePanelInternal = ({ title, currentTab, unreadOnly, toggleUnreadOnly, rooms, ItemContentComponent }: SidePanelProps) => {
	const { t } = useTranslation();
	const unreadFieldId = useId();
	const openedRoom = useOpenedRoom();
	const {
		isTablet,
		sidePanel: { closeSidePanel },
	} = useLayout();
	const isRoomFilter = useIsRoomFilter();

	const ref = usePreventDefault();

	return (
		<Sidepanel role='tabpanel' aria-label={t('Side_panel')}>
			<SidepanelHeader role='heading' aria-label={title}>
				<SidePanelHeaderTitleGroup>
					{isTablet && <IconButton icon='arrow-back' title={t('Back')} size='small' onClick={closeSidePanel} />}
					<SidepanelHeaderTitle>{title}</SidepanelHeaderTitle>
				</SidePanelHeaderTitleGroup>
				<SidePanelHeaderSwitch htmlFor={unreadFieldId} label={t('Unread')}>
					<ToggleSwitch id={unreadFieldId} checked={unreadOnly} onChange={toggleUnreadOnly} />
				</SidePanelHeaderSwitch>
			</SidepanelHeader>
			<SidePanelBody ref={ref}>
				{rooms && rooms.length === 0 && <SidePanelNoResults currentTab={currentTab} />}
				<VirtualizedScrollbars>
					<Virtuoso
						totalCount={rooms.length}
						data={rooms}
						computeItemKey={(_index, room) => ('rid' in room && typeof room.rid === 'string' ? room.rid : _index)}
						components={{ Item: SidepanelListItem, List: SidepanelListWrapper }}
						itemContent={(_, room) => {
							return <ItemContentComponent room={room} openedRoom={openedRoom} isRoomFilter={isRoomFilter} />;
						}}
					/>
				</VirtualizedScrollbars>
			</SidePanelBody>
		</Sidepanel>
	);
};

export const createSidePanel =
	<R extends object>(
		ItemContentComponent: ComponentType<{ room: R; openedRoom: ReturnType<typeof useOpenedRoom>; isRoomFilter: boolean }>,
	) =>
	// oxlint-disable-next-line react/display-name
	({ title, currentTab, unreadOnly, toggleUnreadOnly, rooms }: Omit<SidePanelProps<R>, 'ItemContentComponent'>) => (
		<SidePanelInternal
			title={title}
			currentTab={currentTab}
			unreadOnly={unreadOnly}
			toggleUnreadOnly={toggleUnreadOnly}
			rooms={rooms}
			ItemContentComponent={ItemContentComponent}
		/>
	);
