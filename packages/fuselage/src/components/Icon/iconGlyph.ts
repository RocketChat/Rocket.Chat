import nameToCharacterMapping, { type Keys as IconName } from '@rocket.chat/icons';

/** The classes of an Icon, which every part that draws one carries before its own. */
export const iconClassName = (name: IconName) => `rcx-box rcx-box--full rcx-icon--name-${name} rcx-icon`;

/**
 * The glyph as a character of the icon font. A directional icon needs no direction here: its character is one of a
 * bidi-mirrored pair, so the text around it decides which drawing shows.
 */
export const iconCharacter = (name: IconName) => nameToCharacterMapping[name];
