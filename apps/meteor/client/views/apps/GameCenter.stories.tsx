import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryFn } from '@storybook/react';
import { action } from 'storybook/actions';

import type { IGame } from './GameCenter';
import GameCenterContainer from './GameCenterContainer';
import GameCenterInvitePlayersModal from './GameCenterInvitePlayersModal';
import GameCenterList from './GameCenterList';

const games = [
	{ appId: 'app-1', name: 'Chess', description: 'Play chess with your team', icon: '', location: 'CONTEXTUAL_BAR', url: 'about:blank' },
	{ appId: 'app-2', name: 'Trivia', description: 'Answer questions together', icon: '', location: 'CONTEXTUAL_BAR', url: 'about:blank' },
] as unknown as IGame[];

export default {
	decorators: [mockAppRoot().buildStoryDecorator()],
	parameters: { layout: 'fullscreen' },
} satisfies Meta;

export const List: StoryFn = () => (
	<GameCenterList games={games} isLoading={false} handleClose={action('close')} handleOpenGame={action('open')} />
);

export const Game: StoryFn = () => <GameCenterContainer game={games[0]} handleClose={action('close')} handleBack={action('back')} />;

export const InvitePlayers: StoryFn = () => <GameCenterInvitePlayersModal game={games[0]} onClose={action('close')} />;
