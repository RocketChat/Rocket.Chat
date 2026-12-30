import { renderHook } from '@testing-library/react';

import { useSettingsGroups } from './useSettingsGroups';

const mockSettings = [
	{ _id: 'FileUpload', type: 'group', i18nLabel: 'FileUpload' },
	{ _id: 'FileUpload_MaxFileSize', type: 'int', group: 'FileUpload', i18nLabel: 'FileUpload_MaxFileSize' },
];

const mockTranslations: Record<string, string> = {
	FileUpload: 'File upload',
	FileUpload_MaxFileSize: 'Maximum file upload size (in bytes)',
};

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useSettings: () => mockSettings,
}));

jest.mock('react-i18next', () => ({
	...jest.requireActual('react-i18next'),
	useTranslation: () => ({ t: (key: string) => mockTranslations[key] ?? key }),
}));

it('finds a setting whose label contains parentheses', () => {
	const { result } = renderHook(() => useSettingsGroups('Maximum file upload size (in bytes)'));

	expect(result.current.map(({ _id }) => _id)).toEqual(['FileUpload']);
});
