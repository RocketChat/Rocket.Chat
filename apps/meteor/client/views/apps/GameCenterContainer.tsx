import { Avatar } from '@rocket.chat/fuselage';
import {
	ContextualbarTitle,
	ContextualbarHeader,
	ContextualbarBack,
	ContextualbarContent,
	ContextualbarClose,
	ContextualbarDialog,
} from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import type { IGame } from './GameCenter';
import GameFrame from './layout/GameFrame';

interface IGameCenterContainerProps {
	handleClose: () => void;
	handleBack: (e: any) => void;
	game: IGame;
}

const GameCenterContainer = ({ handleClose, handleBack, game }: IGameCenterContainerProps) => {
	const { t } = useTranslation();

	return (
		<ContextualbarDialog>
			<ContextualbarHeader>
				{handleBack && <ContextualbarBack onClick={handleBack} />}
				<ContextualbarTitle>
					<Avatar url={game.icon} /> {game.name}
				</ContextualbarTitle>
				{handleClose && <ContextualbarClose onClick={handleClose} />}
			</ContextualbarHeader>
			<ContextualbarContent>
				<GameFrame title={t('Apps_Game_Center')} src={game.url} />
			</ContextualbarContent>
		</ContextualbarDialog>
	);
};

export default GameCenterContainer;
