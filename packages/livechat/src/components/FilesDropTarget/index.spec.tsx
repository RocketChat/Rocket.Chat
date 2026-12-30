import { render } from 'preact';
import { act } from 'preact/test-utils';

import { FilesDropTarget } from '.';

let root: HTMLElement;

beforeEach(() => {
	root = document.body.appendChild(document.createElement('div'));
});

afterEach(() => {
	render(null, root);
	root.remove();
});

const uploadViaInput = (accept: string, files: File[], onUpload: jest.Mock) => {
	render(<FilesDropTarget accept={accept} multiple onUpload={onUpload} />, root);

	const input = root.querySelector('input[type="file"]') as HTMLInputElement;
	Object.defineProperty(input, 'files', {
		value: files,
		configurable: true,
	});
	input.dispatchEvent(new Event('change', { bubbles: true }));
};

const uploadViaDrop = (accept: string, files: File[], onUpload: jest.Mock) => {
	render(<FilesDropTarget accept={accept} multiple onUpload={onUpload} />, root);

	const target = root.querySelector('#files-drop-target') as HTMLDivElement;
	act(() => {
		target.dispatchEvent(new Event('dragenter', { bubbles: true }));
	});

	const dropEvent = new Event('drop', { bubbles: true, cancelable: true });
	Object.defineProperty(dropEvent, 'dataTransfer', {
		value: { files },
	});
	act(() => {
		target.dispatchEvent(dropEvent);
	});
};

describe('FilesDropTarget', () => {
	it('accepts files matching an exact MIME type and rejects malformed prefixed types', () => {
		const onUpload = jest.fn();
		const pdf = new File(['a'], 'report.pdf', { type: 'application/pdf' });
		const bogus = new File(['b'], 'fake.pdf', { type: 'sapplication/pdf' });
		const txt = new File(['c'], 'notes.txt', { type: 'text/plain' });

		uploadViaInput('application/pdf', [pdf, bogus, txt], onUpload);

		expect(onUpload).toHaveBeenCalledTimes(1);
		expect(onUpload).toHaveBeenCalledWith([pdf]);
	});

	it('matches exact MIME types case-insensitively on drag and drop', () => {
		const onUpload = jest.fn();
		const png = new File(['a'], 'pic.png', { type: 'image/png' });
		const txt = new File(['b'], 'notes.txt', { type: 'text/plain' });

		uploadViaDrop('IMAGE/PNG', [png, txt], onUpload);

		expect(onUpload).toHaveBeenCalledTimes(1);
		expect(onUpload).toHaveBeenCalledWith([png]);
	});

	it('trims whitespace around comma-separated extensions, wildcards, and exact MIME types', () => {
		const onUpload = jest.fn();
		const jpg = new File(['a'], 'photo.jpg', { type: 'image/jpeg' });
		const pdf = new File(['b'], 'doc.pdf', { type: 'application/pdf' });
		const txt = new File(['c'], 'notes.TXT', { type: 'text/plain' });
		const mp4 = new File(['d'], 'video.mp4', { type: 'video/mp4' });

		uploadViaInput('image/*, application/pdf, .txt', [jpg, pdf, txt, mp4], onUpload);

		expect(onUpload).toHaveBeenCalledTimes(1);
		expect(onUpload).toHaveBeenCalledWith([jpg, pdf, txt]);
	});

	it('ignores trailing commas so files with empty MIME types are not accidentally accepted', () => {
		const onUpload = jest.fn();
		const png = new File(['a'], 'pic.png', { type: 'image/png' });
		const untyped = new File(['b'], 'blob.bin', { type: '' });

		uploadViaInput('image/png, ', [png, untyped], onUpload);

		expect(onUpload).toHaveBeenCalledTimes(1);
		expect(onUpload).toHaveBeenCalledWith([png]);
	});

	it('does not filter out files when accept contains only commas and whitespace', () => {
		const onUpload = jest.fn();
		const txt = new File(['a'], 'notes.txt', { type: 'text/plain' });

		uploadViaInput(' , ', [txt], onUpload);

		expect(onUpload).toHaveBeenCalledTimes(1);
		expect(onUpload).toHaveBeenCalledWith([txt]);
	});
});
