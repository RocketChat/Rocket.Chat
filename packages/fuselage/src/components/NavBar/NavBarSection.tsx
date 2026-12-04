import type { HTMLAttributes } from 'react';
import { Fragment } from 'react';
import { isElement } from 'react-is';
import flattenChildren from 'react-keyed-flatten-children';

import NavBarDivider from './NavBarDivider';
import { cx } from '../../helpers/composeClassNames';
import { Box } from '../Box';

export type NavbarSectionProps = Omit<HTMLAttributes<HTMLDivElement>, 'is'>;

const NavBarSection = ({ children, className, ...props }: NavbarSectionProps) => {
	const groups = flattenChildren(children).filter(isElement);

	return (
		<Box is='div' {...props} className={cx('rcx-navbar-section', className)}>
			{groups.map((child, index) => (
				<Fragment key={index}>
					{child}
					{index < groups.length - 1 && <NavBarDivider />}
				</Fragment>
			))}
		</Box>
	);
};

export default NavBarSection;
