import styled from '@rocket.chat/styled';

const filterWrapperProps = ({ color: _color, backgroundImage: _backgroundImage, ...props }: { color: string; backgroundImage?: string }) =>
	props;

export const Wrapper = styled('div', filterWrapperProps)`
	position: relative;
	isolation: isolate;
	flex-shrink: 0;
	display: flex;
	flex-direction: column;
	justify-content: center;
	align-items: center;
	width: 100vw;
	min-height: 100vh;
	background-image: ${(p) => (p.backgroundImage ? `url('${p.backgroundImage}')` : 'none')};
	background-repeat: no-repeat;
	background-position: center;
	background-size: cover;
	overflow: auto;
	color: ${(p) => p.color};
`;

export const Image = styled('svg')`
	position: absolute;
	inset: 0;
	z-index: -1;
	width: 100%;
	height: 100%;
	pointer-events: none;
`;
