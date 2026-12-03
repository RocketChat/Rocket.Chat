import { Box } from '@rocket.chat/fuselage';
import * as UiKit from '@rocket.chat/ui-kit';
import type { ReactElement } from 'react';

export type FieldsProps = {
	fields: readonly UiKit.TextObject[];
	surfaceRenderer: UiKit.SurfaceRenderer<ReactElement<any>>;
};

// Two columns sized by the message, not the window, so fields read the same in a thread panel and in the room.
const Fields = ({ fields, surfaceRenderer }: FieldsProps) => (
	<Box display='flex' flexDirection='row' flexWrap='wrap' rowGap='x8' columnGap='x16'>
		{fields.map((field, i) => (
			<Box key={i} flexBasis='45%' flexGrow={1} minWidth={0}>
				{surfaceRenderer.renderTextObject(field, 0, UiKit.BlockContext.NONE)}
			</Box>
		))}
	</Box>
);

export default Fields;
