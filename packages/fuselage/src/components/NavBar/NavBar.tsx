import type { HTMLAttributes } from 'react';

import { cx } from '../../helpers/composeClassNames';
import { Box } from '../Box';

export type NavBarProps = HTMLAttributes<HTMLElement>;

const NavBar = ({ className, ...props }: NavBarProps) => <Box is='nav' {...props} className={cx('rcx-navbar', className)} />;

export default NavBar;
