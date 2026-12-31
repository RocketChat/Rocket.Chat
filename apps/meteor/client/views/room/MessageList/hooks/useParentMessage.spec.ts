import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, waitFor } from '@testing-library/react';

import { createFakeMessage } from '../../../../../tests/mocks/data';
import { Messages } from '../../../../stores';
import { useParentMessage } from './useParentMessage';

const mockPost = jest.fn();
jest.mock('../../../../lib/SDKClient', () => ({ sdk: { rest: { post: (...args: unknown[]) => mockPost(...args) } } }));

const parent = createFakeMessage({ msg: 'original' });

const renderParent = () => renderHook(() => useParentMessage(parent._id), { wrapper: mockAppRoot().build() });

afterEach(() => {
	mockPost.mockReset();
	Messages.state.replaceAll([]);
});

it('follows an edit of a loaded parent without asking the server', async () => {
	Messages.state.store(parent);
	const { result } = renderParent();
	await waitFor(() => expect(result.current.data?.msg).toBe('original'));

	act(() => Messages.state.store({ ...parent, msg: 'edited' }));

	await waitFor(() => expect(result.current.data?.msg).toBe('edited'));
	expect(mockPost).not.toHaveBeenCalled();
});

it('replaces the fetched parent with the one that arrives later', async () => {
	mockPost.mockResolvedValue({ messages: [{ ...parent, ts: parent.ts.toISOString(), _updatedAt: parent._updatedAt.toISOString() }] });
	const { result } = renderParent();
	expect(result.current.isLoading).toBe(true);
	await waitFor(() => expect(result.current.data?.msg).toBe('original'), { timeout: 3000 });

	act(() => Messages.state.store({ ...parent, msg: 'edited' }));

	await waitFor(() => expect(result.current).toMatchObject({ isLoading: false, data: { msg: 'edited' } }));
});
