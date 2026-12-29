import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { activeVerification, emoji, peerVerification } from '../testing/fixtures.js';
import MatrixVerificationChallenge from './MatrixVerificationChallenge.js';

const side = 29;
const qr = Uint8ClampedArray.from({ length: side * side }, (_, index) => Number((index * 7 + Math.floor(index / side) * 3) % 5 < 2));

/** Each phase of verifying a person or another device of one's own. */
const meta = {
	component: MatrixVerificationChallenge,
	args: {
		peer: '@bob:example.org',
		state: { ...peerVerification, phase: 'requested' },
		failed: false,
		busy: false,
		run: action('run'),
	},
} satisfies Meta<typeof MatrixVerificationChallenge>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Requested: Story = {};

export const IncomingInTimeline: Story = {
	args: { inRoom: true, state: { ...peerVerification, phase: 'incoming', timeline: true } },
};

export const ChooseMethod: Story = {
	args: { state: { ...peerVerification, phase: 'ready', canSas: true, canShowQr: true, canScanQr: true } },
};

export const CompareEmoji: Story = { args: { state: { ...peerVerification, ...emoji, phase: 'sas' } } };

export const CompareEmojiWithOwnDevice: Story = {
	args: { own: true, deviceLabel: 'Firefox on Linux', state: { ...activeVerification, ...emoji, phase: 'sas' } },
};

export const ShowQrCode: Story = { args: { state: { ...peerVerification, phase: 'qr', qr } } };

export const Scanned: Story = { args: { state: { ...peerVerification, phase: 'scanned' } } };

export const WaitingForPeer: Story = { args: { state: { ...peerVerification, phase: 'waiting', confirmed: true } } };
