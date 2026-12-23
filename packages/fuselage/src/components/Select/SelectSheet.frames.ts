import { styled, Text, View } from '../../primitives';

/** The field that opens the sheet of a native `Select` or `MultiSelect`. */
export const SelectTriggerFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	justifyContent: 'space-between',
	paddingHorizontal: 12,
	paddingVertical: 10,
	borderWidth: 1,
	borderRadius: 'medium',
	variants: {
		border: { default: { borderColor: 'rcx-stroke-light' }, error: { borderColor: 'rcx-font-danger' } },
		look: { enabled: { backgroundColor: 'rcx-surface-light' }, disabled: { backgroundColor: 'rcx-surface-disabled' } },
	},
});

export const SelectTriggerText = styled(Text, {
	flex: 1,
	fontSize: '0.875rem',
	lineHeight: '1.25rem',
	variants: {
		tone: { value: { color: 'rcx-font-titles-labels' }, placeholder: { color: 'rcx-font-annotation' } },
	},
});

export const SelectOptionFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	paddingHorizontal: 16,
	paddingVertical: 14,
	borderBottomWidth: 1,
	borderBottomColor: 'rcx-stroke-extra-light',
});

export const SelectOptionText = styled(Text, {
	flex: 1,
	fontSize: '0.875rem',
	lineHeight: '1.25rem',
	color: 'rcx-font-titles-labels',
});
