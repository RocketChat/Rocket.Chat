import type { DOMAttributes } from 'react';

import type { WebPressAlias } from '../../types/WebAttributes';
import type { PressableContract } from './Pressable.contract';

export type PressableProps<TElement extends Element> = PressableContract & {
	press: WebPressAlias<TElement> & Pick<DOMAttributes<TElement>, 'onPointerDown' | 'onPointerUp'>;
};

/** Makes the frame it wraps pressable on React Native. On the web the render element already carries the press, so it renders nothing of its own. */
export const Pressable = <TElement extends Element>({ children }: PressableProps<TElement>) => <>{children}</>;
