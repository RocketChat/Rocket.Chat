import PasskeysTable from './PasskeysTable';
import { usePasskeys } from './usePasskeys';

export type PasskeysTableWithDataProps = {
	supportsPasskeys: boolean;
	onOpen: (passkeyId: string) => void;
};

const PasskeysTableWithData = ({ supportsPasskeys, onOpen }: PasskeysTableWithDataProps) => {
	const { data: passkeys, isPending, isError, refetch } = usePasskeys();

	return (
		<PasskeysTable
			passkeys={passkeys}
			isPending={isPending}
			isError={isError}
			supportsPasskeys={supportsPasskeys}
			onRetry={() => void refetch()}
			onOpen={onOpen}
		/>
	);
};

export default PasskeysTableWithData;
