import { cx } from '../../helpers/composeClassNames';
import { ItemGroup, type ItemGroupProps } from '../Item';

export type SidepanelListProps = Omit<ItemGroupProps, 'is'>;

function SidepanelList({ className, insetBlock = 'sm', ...props }: SidepanelListProps) {
	return <ItemGroup role='list' {...props} insetBlock={insetBlock} className={cx('rcx-sidepanel-list', className)} />;
}

export default SidepanelList;
