import OptionsList from './OptionsList';
import OptionsRoot, { type OptionsRootProps } from './OptionsRoot';
import { PopoverSurface } from '../PopoverSurface';
import { Scrollable } from '../Scrollable';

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
