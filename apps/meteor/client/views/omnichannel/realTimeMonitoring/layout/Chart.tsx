import { Box } from '@rocket.chat/fuselage';
import type { MutableRefObject } from 'react';

import ChartFrame from '../../../../components/dashboards/ChartFrame';

export type ChartProps = { canvasRef: MutableRefObject<HTMLCanvasElement | null> };

const style = {
	minHeight: '250px',
};

/**
 * The padded, fixed-height area a chart.js canvas draws in.
 */
const Chart = ({ canvasRef }: ChartProps) => (
	<Box padding='x20'>
		<ChartFrame height={260}>
			<canvas ref={canvasRef} style={style}></canvas>
		</ChartFrame>
	</Box>
);

export default Chart;
