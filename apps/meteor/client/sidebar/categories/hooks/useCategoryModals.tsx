import type { ISidebarCategory } from '@rocket.chat/core-typings';
import { useSetModal } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';

import type { MovableRoom } from './useUserSidebarCategories';
import ArchiveRoomsModal from '../ArchiveRoomsModal';
import type { ArchiveRoomsModalProps } from '../ArchiveRoomsModal';
import CreateCategoryModal from '../CreateCategoryModal';
import DeleteCategoryModal from '../DeleteCategoryModal';
import ManageCategoryModal from '../ManageCategoryModal';

export const useCategoryModals = () => {
	const setModal = useSetModal();

	return useMemo(() => {
		const onClose = () => setModal(null);

		return {
			openCreate: (room?: MovableRoom) => setModal(<CreateCategoryModal room={room} onClose={onClose} />),
			openManage: (category: ISidebarCategory) => setModal(<ManageCategoryModal category={category} onClose={onClose} />),
			openDelete: (category: ISidebarCategory) => setModal(<DeleteCategoryModal category={category} onClose={onClose} />),
			openArchiveRooms: (props: Omit<ArchiveRoomsModalProps, 'onClose'>) => setModal(<ArchiveRoomsModal {...props} onClose={onClose} />),
		};
	}, [setModal]);
};
