import { Image, styled, View } from '../../../../src/primitives';

export const ProbeImage = styled(Image, { objectFit: 'cover' });

export const ProbeRoundImage = styled(ProbeImage, { borderRadius: 'full' });

const ProbePill = styled(View, { paddingInline: 'x16', minHeight: 12 });

export const ProbeBadge = styled(ProbePill, { minHeight: 16 });
