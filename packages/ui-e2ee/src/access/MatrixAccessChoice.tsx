import { Divider, Icon, Item, ItemContent, ItemDescription, ItemLink, ItemTitle } from '@rocket.chat/fuselage';

type MatrixAccessChoiceProps = {
	icon: 'desktop' | 'key' | 'warning';
	title: string;
	description: string;
	onSelect: () => void;
};

const MatrixAccessChoice = ({ icon, title, description, onSelect }: MatrixAccessChoiceProps) => (
	<>
		<Divider flush />
		<Item inset='sm' insetBlock='lg' interactive multiline>
			<Icon name={icon} size='x20' color={icon === 'warning' ? 'status-font-on-warning' : 'secondary-info'} />
			<ItemContent>
				<ItemTitle truncate={false}>
					<ItemLink is='button' onClick={onSelect}>
						{title}
					</ItemLink>
				</ItemTitle>
				<ItemDescription truncate={false}>{description}</ItemDescription>
			</ItemContent>
			<Icon name='chevron-right' size='x16' color='secondary-info' />
		</Item>
	</>
);

export default MatrixAccessChoice;
