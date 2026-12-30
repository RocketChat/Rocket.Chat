import { Avatar, Box, IconButton, Table, TableBody, TableCell, TableHead, TableRow } from '@rocket.chat/fuselage';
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

const preventModifiedActivation = (e: KeyboardEvent<HTMLElement>): void => {
	if ((e.key === 'Enter' || e.key === ' ') && (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.nativeEvent.isComposing)) {
		e.preventDefault();
	}
};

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
								<TableRow key={key} action onClick={() => handleOpenGame(game)}>
									<TableCell>
										<Box
											is='button'
											type='button'
											display='flex'
											alignItems='center'
											textAlign='start'
											gap='x8'
											backgroundColor='transparent'
											borderWidth='none'
											padding={0}
											color='inherit'
											fontScale='p2'
											cursor='pointer'
											focusable
											onKeyDown={preventModifiedActivation}
											onKeyUp={preventModifiedActivation}
											onClick={(e) => {
												e.stopPropagation();
												handleOpenGame(game);
											}}
										>
											<Avatar url={game.icon} /> {game.name}
										</Box>
									</TableCell>
									<TableCell>{game.description}</TableCell>
									<TableCell>
										<IconButton
											icon='plus'
											size='small'
											title={t('Apps_Game_Center_Invite_Friends')}
											aria-label={t('Apps_Game_Center_Invite_Friends')}
											onKeyDown={preventModifiedActivation}
											onKeyUp={preventModifiedActivation}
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
				)}
			</ContextualbarContent>
		</ContextualbarDialog>
	);
};

export default memo(GameCenterList);
