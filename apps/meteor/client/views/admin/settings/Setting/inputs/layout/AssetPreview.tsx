import { Icon } from '@rocket.chat/fuselage';

type AssetPreviewProps = {
	'url'?: string;
	'aria-label': string;
};

/**
 * The thumbnail of an asset setting's file, or an upload placeholder when there is none.
 */
const AssetPreview = ({ url, 'aria-label': ariaLabel }: AssetPreviewProps) =>
	url ? (
		<div className='preview' style={{ backgroundImage: `url(${url})` }} role='img' aria-label={ariaLabel} />
	) : (
		<div className='preview no-file background-transparent-light secondary-font-color'>
			<Icon size='x16' name='upload' />
		</div>
	);

export default AssetPreview;
