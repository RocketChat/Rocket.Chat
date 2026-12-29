import type { StageTile } from '../lib/stageTiles.js';
import ParticipantTile from '../tile/ParticipantTile.js';
import SelfTile from '../tile/SelfTile.js';

export type MainTileProps = {
	tile: StageTile;
};

/** A stage tile at full size: a grid cell, or the large view. */
const MainTile = ({ tile }: MainTileProps) =>
	tile.kind === 'self' ? (
		<SelfTile
			displayName={tile.displayName}
			avatarUrl={tile.avatarUrl}
			muted={tile.muted}
			held={tile.held}
			cameraStream={tile.cameraStream}
			audioStream={tile.audioStream}
			handPosition={tile.handPosition}
			reaction={tile.reaction}
			participantId={tile.id}
			sendHeight={tile.sendHeight}
			cameraStarting={tile.cameraStarting}
		/>
	) : (
		<ParticipantTile
			displayName={tile.displayName}
			avatarUrl={tile.avatarUrl}
			muted={tile.muted}
			held={tile.held}
			cameraStream={tile.cameraStream}
			audioStream={tile.audioStream}
			handPosition={tile.handPosition}
			reaction={tile.reaction}
			participantId={tile.id}
		/>
	);

export default MainTile;
