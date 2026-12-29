import { Skeleton } from '../Skeleton/index.js';
import Option from './Option.js';

const OptionSkeleton = () => (
	<Option aria-hidden>
		<Skeleton width='100%' />
	</Option>
);

export default OptionSkeleton;
