import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { createFakeMessage } from '../../../../tests/mocks/data';
import { useUnavailableActionReason } from './useUnavailableActionReason';

type Action = Parameters<typeof useUnavailableActionReason>[0];

const labels: [Action, string][] = [
	['apps', 'Apps'],
	['copy-link', 'Copy link'],
	['forward', 'Forward message'],
	['reply-in-dm', 'Reply in direct message'],
];
const encrypted = createFakeMessage({ t: 'e2e' });
const plain = createFakeMessage({ t: undefined });
const abacRoom = { abacAttributes: [{ key: 'level', values: ['secret'] }] };

const wrapper = mockAppRoot()
	.withTranslations('en', 'core', {
		Action_not_available_encrypted_content: '{{action}} is unavailable',
		Apps: 'Apps',
		Copy_link: 'Copy link',
		Forward_message: 'Forward message',
		Reply_in_direct_message: 'Reply in direct message',
	})
	.build();

const getReason = (...args: Parameters<typeof useUnavailableActionReason>) =>
	renderHook(() => useUnavailableActionReason(...args), { wrapper }).result.current;

it.each(labels)('offers %s on a plain message', (action) => {
	expect(getReason(action, plain, {})).toBeUndefined();
});

it.each(labels)('explains that %s is not available for encrypted content, also in an ABAC room', (action, label) => {
	expect(getReason(action, encrypted, abacRoom)).toBe(`${label} is unavailable`);
});

it.each<[Action, string | undefined]>([
	['apps', undefined],
	['copy-link', 'Not_available_for_ABAC_enabled_rooms'],
	['forward', 'Not_available_for_ABAC_enabled_rooms'],
	['reply-in-dm', 'Not_available_for_ABAC_enabled_rooms'],
])('answers for %s on a plain message of an ABAC room', (action, reason) => {
	expect(getReason(action, plain, abacRoom)).toBe(reason);
});
