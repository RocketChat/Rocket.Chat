import { Box } from '@rocket.chat/fuselage';
import * as UiKit from '@rocket.chat/ui-kit';
import type { ReactElement } from 'react';
import { View, type DimensionValue } from 'react-native';

export type FieldsProps = {
	fields: readonly UiKit.TextObject[];
	surfaceRenderer: UiKit.SurfaceRenderer<ReactElement<any>>;
};

const Fields = ({ fields, surfaceRenderer }: FieldsProps) => (
	<Box display='flex' flexDirection='row' flexWrap='wrap' rowGap='x8' columnGap='x16'>
		{fields.map((field, i) => (
			<View key={i} style={{ flexBasis: '45%' as DimensionValue, flexGrow: 1, minWidth: 0 }}>
				{surfaceRenderer.renderTextObject(field, 0, UiKit.BlockContext.NONE)}
			</View>
		))}
	</Box>
);

export default Fields;
