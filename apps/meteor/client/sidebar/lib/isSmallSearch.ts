import type { RoomListItemViewMode } from '../../components/RoomListItem/RoomListItem';

export const isSmallSearch = (viewMode: RoomListItemViewMode | undefined): boolean => viewMode === 'condensed' || viewMode === 'medium';
