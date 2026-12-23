import { Icon } from '../../../primitives';
import ItemActions from '../../Item/ItemActions';

const ThreadMessageUnfollow = () => (
	<ItemActions reveal='hover'>
		<Icon size='x16' name='bell-off' color='secondary-info' />
	</ItemActions>
);

export default ThreadMessageUnfollow;
