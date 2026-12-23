import { useState } from 'react';

import BottomSheet from '../../helpers/BottomSheet.native';
import { Icon, Pressable, styled, Text, View } from '../../primitives';

export type MenuOption = {
	label: string;
	action: () => void;
	danger?: boolean;
	disabled?: boolean;
};

export type MenuProps = {
	options: MenuOption[];
	title?: string;
};

const MenuTriggerFrame = styled(View, {
	width: 32,
	height: 32,
	alignItems: 'center',
	justifyContent: 'center',
});

const MenuOptionFrame = styled(View, {
	paddingHorizontal: 16,
	paddingVertical: 14,
	borderBottomWidth: 1,
	borderBottomColor: 'rcx-stroke-extra-light',
	variants: {
		look: { enabled: { opacity: 1 }, disabled: { opacity: 0.5 } },
	},
});

const MenuOptionLabel = styled(Text, {
	fontSize: '0.875rem',
	lineHeight: '1.25rem',
	variants: {
		tone: { default: { color: 'rcx-font-titles-labels' }, danger: { color: 'rcx-font-danger' } },
	},
});

function Menu({ options, title = 'Options' }: MenuProps) {
	const [open, setOpen] = useState(false);

	return (
		<>
			<Pressable
				press={{ 'role': 'button', 'aria-label': title, 'aria-haspopup': 'menu', 'aria-expanded': open, 'onPress': () => setOpen(true) }}
				frame
			>
				<MenuTriggerFrame>
					<Icon name='kebab' size='x20' color='rcx-font-hint' />
				</MenuTriggerFrame>
			</Pressable>
			<BottomSheet open={open} onClose={() => setOpen(false)}>
				{options.map(({ label, action, danger = false, disabled = false }) => (
					<Pressable
						key={label}
						press={{
							role: 'menuitem',
							disabled,
							onPress: () => {
								setOpen(false);
								action();
							},
						}}
						frame
					>
						<MenuOptionFrame look={disabled ? 'disabled' : 'enabled'}>
							<MenuOptionLabel tone={danger ? 'danger' : 'default'}>{label}</MenuOptionLabel>
						</MenuOptionFrame>
					</Pressable>
				))}
			</BottomSheet>
		</>
	);
}

export default Menu;
