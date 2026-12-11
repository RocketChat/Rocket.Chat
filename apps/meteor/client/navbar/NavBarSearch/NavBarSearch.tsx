import { useOverlayTrigger } from '@react-aria/overlays';
import { useOverlayTriggerState } from '@react-stately/overlays';
import { Box, Icon, IconButton, TextInput } from '@rocket.chat/fuselage';
import { useStableCallback, useMergedRefs } from '@rocket.chat/fuselage-hooks';
import { useShortcut } from '@rocket.chat/ui-client';
import { useCallback, useRef } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import NavBarSearchListBox from './NavBarSearchListbox';
import { getShortcutLabel } from './getShortcutLabel';
import { SearchActiveOptionContext, useSearchActiveOption } from './hooks/useSearchActiveOption';
import { useSearchClick } from './hooks/useSearchClick';
import { useSearchFocus } from './hooks/useSearchFocus';

const NavBarSearch = () => {
	const { t } = useTranslation();
	const shortcut = getShortcutLabel();

	const placeholder = [t('Search_rooms'), shortcut].filter(Boolean).join(' ');

	const methods = useForm({ defaultValues: { filterText: '' } });
	const { register, resetField, setFocus, control } = methods;
	const filterText: string = useWatch({ control, name: 'filterText' });
	const isDirty = filterText !== '';

	const { ref: filterRef, ...rest } = register('filterText');

	const triggerRef = useRef(null);
	const mergedRefs = useMergedRefs(filterRef, triggerRef);

	const state = useOverlayTriggerState({});
	const { triggerProps, overlayProps } = useOverlayTrigger({ type: 'listbox' }, state, triggerRef);
	const { onPress: _, ...cleanTriggerProps } = triggerProps;

	const { activeId, handleKeyDown, handleInput, contextValue } = useSearchActiveOption(state, overlayProps.id);
	const handleFocus = useSearchFocus(state);
	const handleClick = useSearchClick(state);

	const handleEscSearch = useCallback(() => {
		resetField('filterText');
		state.close();
	}, [resetField, state]);

	const handleClearText = useStableCallback(() => {
		resetField('filterText');
		setFocus('filterText');
	});

	const handleFocusSearch = useCallback(
		(event: globalThis.KeyboardEvent) => {
			event.preventDefault();
			setFocus('filterText');
		},
		[setFocus],
	);

	const handleEscapeShortcut = useCallback(
		(event: globalThis.KeyboardEvent) => {
			event.preventDefault();
			handleEscSearch();
		},
		[handleEscSearch],
	);

	useShortcut('$mod+K', handleFocusSearch, {
		descriptionKey: 'Keyboard_Shortcuts_Open_Channel_Slash_User_Search',
		category: 'Navigation',
		ignoreInputs: false,
	});
	useShortcut('$mod+P', handleFocusSearch, {
		descriptionKey: 'Keyboard_Shortcuts_Open_Channel_Slash_User_Search',
		category: 'Navigation',
		ignoreInputs: false,
	});
	useShortcut('Escape', handleEscapeShortcut, { category: 'Navigation', ignoreInputs: false });

	return (
		<FormProvider {...methods}>
			<Box width='100%' maxWidth='x622' role='search' aria-label={t('Search_rooms')} marginInline={8} position='relative'>
				<TextInput
					{...rest}
					{...cleanTriggerProps}
					onFocus={handleFocus}
					onKeyDown={handleKeyDown}
					onInput={handleInput}
					aria-activedescendant={activeId}
					onClick={handleClick}
					autoComplete='off'
					placeholder={placeholder}
					ref={mergedRefs}
					role='combobox'
					aria-autocomplete='list'
					aria-keyshortcuts='Control+K Meta+K Control+P Meta+P'
					small
					endAddon={
						isDirty ? (
							<IconButton size='mini' icon='cross' aria-label={t('Clear')} onClick={handleClearText} />
						) : (
							<Icon name='magnifier' size='x20' aria-label={t('Search')} />
						)
					}
				/>
				{state.isOpen && (
					<SearchActiveOptionContext.Provider value={contextValue}>
						<NavBarSearchListBox state={state} overlayProps={overlayProps} />
					</SearchActiveOptionContext.Provider>
				)}
			</Box>
		</FormProvider>
	);
};

export default NavBarSearch;
