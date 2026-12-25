import { Avatar, IconButton, Table, TableBody, TableCell, TableHead, TableRow } from '@rocket.chat/fuselage';
import {
	ContextualbarHeader,
	ContextualbarTitle,
	ContextualbarClose,
	ContextualbarContent,
	ContextualbarDialog,
	ContextualbarSkeleton,
} from '@rocket.chat/ui-client';
import { useSetModal } from '@rocket.chat/ui-contexts';
import type { KeyboardEvent } from 'react';
import { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import type { IGame } from './GameCenter';
import GameCenterInvitePlayersModal from './GameCenterInvitePlayersModal';

interface IGameCenterListProps {
	handleClose: () => void;
	handleOpenGame: (game: IGame) => void;
	games?: IGame[];
	isLoading: boolean;
}

const GameCenterList = ({ handleClose, handleOpenGame, games, isLoading }: IGameCenterListProps) => {
	const { t } = useTranslation();
	const setModal = useSetModal();

	const handleInvitePlayer = useCallback(
		(game: IGame) => {
			const handleClose = (): void => {
				setModal(null);
			};
			setModal(<GameCenterInvitePlayersModal onClose={handleClose} game={game} />);
		},
		[setModal],
	);

	if (isLoading) {
		return <ContextualbarSkeleton />;
	}

	return (
		<ContextualbarDialog>
			<ContextualbarHeader>
				<ContextualbarTitle>{t('Apps_Game_Center')}</ContextualbarTitle>
				{handleClose && <ContextualbarClose onClick={handleClose} />}
			</ContextualbarHeader>
			<ContextualbarContent>
				{games && (
					<div>
						<Table>
							<TableHead>
								<TableRow>
									<TableCell>{t('Name')}</TableCell>
									<TableCell>{t('Description')}</TableCell>
									<TableCell></TableCell>
								</TableRow>
							</TableHead>
							<TableBody>
								{games.map((game, key) => (
									<TableRow
										key={key}
										action
										tabIndex={0}
										role='button'
										onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
											if (e.target !== e.currentTarget) {
												return;
											}
											if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.nativeEvent.isComposing) {
												return;
											}
											if (e.key === 'Enter' || e.key === ' ') {
												e.preventDefault();
												handleOpenGame(game);
											}
										}}
										onClick={() => handleOpenGame(game)}
									>
										<TableCell>
											<Avatar url={game.icon} /> {game.name}
										</TableCell>
										<TableCell>{game.description}</TableCell>
										<TableCell>
											<IconButton
												size='small'
												icon='plus'
												title={t('Apps_Game_Center_Invite_Friends')}
												aria-label={t('Apps_Game_Center_Invite_Friends')}
												onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
													if (e.key === 'Enter' || e.key === ' ') {
														e.stopPropagation();
													}
												}}
												onClick={(e) => {
													e.stopPropagation();
													handleInvitePlayer(game);
												}}
											/>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}
			</ContextualbarContent>
		</ContextualbarDialog>
	);
};

export default memo(GameCenterList);
