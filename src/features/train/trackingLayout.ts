import type { TrackingType } from '../../domain/types';

export interface TrackingColumns {
  hasWeightCol: boolean;
  hasRepsCol: boolean;
  hasDurationCol: boolean;
  gridTemplateColumns: string;
}

export function getTrackingColumns(
  trackingType: TrackingType,
  isUnilateral: boolean,
): TrackingColumns {
  const hasWeightCol =
    trackingType === 'weight_reps' ||
    trackingType === 'weighted_bodyweight' ||
    trackingType === 'assisted_bodyweight' ||
    trackingType === 'weighted_duration';

  const hasRepsCol =
    trackingType === 'weight_reps' ||
    trackingType === 'bodyweight_reps' ||
    trackingType === 'weighted_bodyweight' ||
    trackingType === 'assisted_bodyweight';

  const hasDurationCol = trackingType === 'duration' || trackingType === 'weighted_duration';
  const badgeColWidth = isUnilateral ? '36px' : '30px';

  let gridTemplateColumns: string;
  if (hasWeightCol && hasRepsCol) {
    gridTemplateColumns = `${badgeColWidth} minmax(0,1fr) 58px 48px 40px 44px`;
  } else if (hasWeightCol && hasDurationCol) {
    gridTemplateColumns = `${badgeColWidth} minmax(0,1fr) 52px 78px 38px 44px`;
  } else if (hasDurationCol) {
    gridTemplateColumns = `${badgeColWidth} minmax(0,1fr) 80px 42px 44px`;
  } else {
    gridTemplateColumns = `${badgeColWidth} minmax(0,1fr) 62px 44px 44px`;
  }

  return { hasWeightCol, hasRepsCol, hasDurationCol, gridTemplateColumns };
}
