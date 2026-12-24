const mockSearchIndexLoaded = jest.fn();

jest.mock('./rocketchat.e2e', () => ({}));
jest.mock('../e2eeSearch/e2eSearchIndex', () => {
	mockSearchIndexLoaded();
	return {};
});

it('loads the search index together with the session', async () => {
	await import('.');

	expect(mockSearchIndexLoaded).toHaveBeenCalledTimes(1);
});
