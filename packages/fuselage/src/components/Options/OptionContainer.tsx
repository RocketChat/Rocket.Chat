import OptionsList from './OptionsList.js';
import OptionsRoot, { type OptionsRootProps } from './OptionsRoot.js';
import { PopoverSurface } from '../PopoverSurface/index.js';
import { Scrollable } from '../Scrollable/index.js';

export type OptionContainerProps = OptionsRootProps;

/** A popup for options its consumer lays out, such as a `Listbox`. */
function OptionContainer({ style, ...props }: OptionContainerProps) {
	return (
		<OptionsRoot style={style}>
			<PopoverSurface elevation='1'>
				<Scrollable vertical smooth>
					<OptionsList {...props} is='div' cap='x240' modifiers={['container']} />
				</Scrollable>
			</PopoverSurface>
		</OptionsRoot>
	);
}

export default OptionContainer;
