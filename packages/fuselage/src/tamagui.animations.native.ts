import { createAnimations } from '@tamagui/animations-react-native';

import { motion } from './tamagui.tokens';

const easing = (name: keyof typeof motion.easing) => `cubic-bezier(${motion.easing[name].join(', ')})`;

/** The transitions a native frame names, with the timing of the motion tokens its web frame states as CSS. */
export const animations = createAnimations({
	drawer: { type: 'timing', duration: motion.duration.long, easing: easing('standard') },
});
