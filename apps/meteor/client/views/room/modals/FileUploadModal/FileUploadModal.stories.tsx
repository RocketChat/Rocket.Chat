import type { StoryObj, Meta } from '@storybook/react';

import FileUploadModal from '.';

export default {
	component: FileUploadModal,
	parameters: {
		layout: 'fullscreen',
		actions: { argTypesRegex: '^on.*' },
	},
	args: {
		file: new File(['The lazy brown fox jumped over the lazy brown fox.'], 'test.txt', { type: 'text/plain' }),
		fileName: 'test.txt',
	},
} satisfies Meta<typeof FileUploadModal>;

export const Default: StoryObj<typeof FileUploadModal> = {
	name: 'FileUploadModal',
};

const IMAGE_URL = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#a3c1f5"/></svg>')}`;

export const Image: StoryObj<typeof FileUploadModal> = {
	args: {
		file: new File(['image'], 'photo.svg', { type: 'image/svg+xml' }),
		fileName: 'photo.svg',
		previewUrl: IMAGE_URL,
	},
};

export const Video: StoryObj<typeof FileUploadModal> = {
	args: {
		file: new File(['video'], 'clip.mp4', { type: 'video/mp4' }),
		fileName: 'clip.mp4',
		previewUrl: 'data:video/mp4;base64,',
	},
};
