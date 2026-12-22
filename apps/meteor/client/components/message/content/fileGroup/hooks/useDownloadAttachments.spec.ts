import type { FileAttachmentProps } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { useDownloadAttachments } from './useDownloadAttachments';

const mockDispatchToastMessage = jest.fn();
const mockForAttachmentDownload = jest.fn();
const mockRegisterDownloadForUid = jest.fn();
const mockDownload = jest.fn();

jest.mock('../../../../../hooks/useDownloadFromServiceWorker', () => ({
	forAttachmentDownload: (...args: unknown[]) => mockForAttachmentDownload(...args),
	registerDownloadForUid: (...args: unknown[]) => mockRegisterDownloadForUid(...args),
}));

jest.mock('../../../../../lib/download', () => ({
	download: (...args: unknown[]) => mockDownload(...args),
}));

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useMediaUrl: () => (url: string) => url,
	useToastMessageDispatch: () => mockDispatchToastMessage,
}));

const plain: FileAttachmentProps = { type: 'file', title: 'a.pdf', title_link: '/file-upload/a/a.pdf', title_link_download: true };
const encrypted = (name: string): FileAttachmentProps => ({
	type: 'file',
	title: name,
	title_link: `/file-decrypt/${name}`,
	title_link_download: true,
});

const setController = (controller: object | null) =>
	Object.defineProperty(navigator.serviceWorker, 'controller', { configurable: true, value: controller });

const downloadAttachments = (attachments: FileAttachmentProps[]) => {
	const { result } = renderHook(() => useDownloadAttachments(), { wrapper: mockAppRoot().build() });
	result.current(attachments);
};

beforeEach(() => {
	jest.clearAllMocks();
});

afterEach(() => {
	Reflect.deleteProperty(navigator.serviceWorker, 'controller');
});

it('should report once that encrypted files cannot be downloaded without a service worker, and still download the others', () => {
	setController(null);

	downloadAttachments([encrypted('b.pdf'), plain, encrypted('c.pdf')]);

	expect(mockDispatchToastMessage).toHaveBeenCalledTimes(1);
	expect(mockDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: 'Download_Disabled' });
	expect(mockRegisterDownloadForUid).not.toHaveBeenCalled();
	expect(mockDownload).toHaveBeenCalledWith('/file-upload/a/a.pdf?download', 'a.pdf');
});

it('should download encrypted files through the service worker', () => {
	setController({});

	downloadAttachments([encrypted('b.pdf')]);

	expect(mockForAttachmentDownload).toHaveBeenCalledWith(expect.any(String), '/file-decrypt/b.pdf');
	expect(mockDispatchToastMessage).not.toHaveBeenCalled();
});
