import nameToCharacterMapping, { type Keys as IconName } from '@rocket.chat/icons';

import { prependClassName } from '../../helpers/prependClassName';

/** The classes of an icon, before the ones its caller gives it. */
export const iconClassName = (name: IconName, className?: string) =>
	prependClassName(className, `rcx-box rcx-box--full rcx-icon--name-${name} rcx-icon`);

/**
 * The glyph as a character of the icon font. A directional icon needs no direction here: its character is one of a
 * bidi-mirrored pair, so the text around it decides which drawing shows.
 */
export const iconCharacter = (name: IconName) => nameToCharacterMapping[name];

/** What each icon of the set gives the element that shows it, by its name. */
export const iconTable = (draw: (name: IconName) => object): Record<string, object> =>
	Object.fromEntries((Object.keys(nameToCharacterMapping) as IconName[]).map((name) => [name, draw(name)]));
