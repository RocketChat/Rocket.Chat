import { FieldRow, Skeleton } from '@rocket.chat/fuselage';

const PasswordFieldSkeleton = () => (
	<>
		<Skeleton width={65} height={20} />
		<FieldRow>
			<Skeleton width={232} height={26} />
			<Skeleton width={20} height={20} variant='circle' />
		</FieldRow>
		<FieldRow>
			<Skeleton width={105} height={26} />
			<Skeleton width={20} height={20} variant='circle' />
		</FieldRow>
	</>
);

export default PasswordFieldSkeleton;
