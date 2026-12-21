// What each map measures today: `max` metrics only come down and `min` ones only go up, so a fix lowers its ceiling in the same change.
export interface Ceilings { max: Record<string, number>; min: Record<string, number> }

export const CEILINGS: Record<number, Ceilings> = {
  0: {
    max: { strandedNodes: 167, sealedNodes: 48, islands: 53, oneWayLinks: 156, deadEnds: 0, lowNodes: 28, trapNodes: 0, rampsOneWay: 0, rampsBlocked: 0, spawnsBlocked: 0, spawnsOffFloor: 0, spawnsOutside: 0, spawnsOffNav: 0, spawnsStranded: 0, spawnSight: 0, objectivesStranded: 0, ledgesTooHigh: 108, sightMax: 85, sightP90: 76, sightOverCap: 25, outOfBounds: 0, openWallTops: 0, pickupsBad: 0, symmetryMismatch: 0 },
    min: { coverShare: 0.559, spawnMinGap: 10, spawnPathMin: -1, pickupMinGap: 9 },
  },
  1: {
    max: { strandedNodes: 59, sealedNodes: 28, islands: 40, oneWayLinks: 263, deadEnds: 2, lowNodes: 0, trapNodes: 0, rampsOneWay: 0, rampsBlocked: 0, spawnsBlocked: 0, spawnsOffFloor: 0, spawnsOutside: 0, spawnsOffNav: 0, spawnsStranded: 0, spawnSight: 0, objectivesStranded: 0, ledgesTooHigh: 51, sightMax: 130, sightP90: 130, sightOverCap: 0, outOfBounds: 0, openWallTops: 0, pickupsBad: 0, symmetryMismatch: 0 },
    min: { coverShare: 0.014, spawnMinGap: 28.28, spawnPathMin: -1, pickupMinGap: 76.84 },
  },
  2: {
    max: { strandedNodes: 252, sealedNodes: 55, islands: 56, oneWayLinks: 37, deadEnds: 17, lowNodes: 6, trapNodes: 4, rampsOneWay: 0, rampsBlocked: 0, spawnsBlocked: 0, spawnsOffFloor: 0, spawnsOutside: 0, spawnsOffNav: 0, spawnsStranded: 0, spawnSight: 0, objectivesStranded: 0, ledgesTooHigh: 107, sightMax: 54, sightP90: 45, sightOverCap: 0, outOfBounds: 0, openWallTops: 0, pickupsBad: 1, symmetryMismatch: 0 },
    min: { coverShare: 0.595, spawnMinGap: 4.03, spawnPathMin: -1, pickupMinGap: 8.96 },
  },
  3: {
    max: { strandedNodes: 53, sealedNodes: 0, islands: 3, oneWayLinks: 62, deadEnds: 0, lowNodes: 0, trapNodes: 53, rampsOneWay: 6, rampsBlocked: 0, spawnsBlocked: 0, spawnsOffFloor: 0, spawnsOutside: 0, spawnsOffNav: 0, spawnsStranded: 0, spawnSight: 0, objectivesStranded: 0, ledgesTooHigh: 0, sightMax: 83, sightP90: 74, sightOverCap: 272, outOfBounds: 0, openWallTops: 0, pickupsBad: 0, symmetryMismatch: 0, objectiveSeconds: 7 },
    min: { coverShare: 0.033, spawnMinGap: 1.44, spawnPathMin: -1, pickupMinGap: -1 },
  },
  4: {
    max: { strandedNodes: 0, sealedNodes: 0, islands: 0, oneWayLinks: 11, deadEnds: 1, lowNodes: 0, trapNodes: 0, rampsOneWay: 0, rampsBlocked: 0, spawnsBlocked: 0, spawnsOffFloor: 0, spawnsOutside: 0, spawnsOffNav: 0, spawnsStranded: 0, spawnSight: 0, objectivesStranded: 0, ledgesTooHigh: 0, sightMax: 84, sightP90: 77, sightOverCap: 480, outOfBounds: 0, openWallTops: 0, pickupsBad: 0, symmetryMismatch: 0, objectiveSeconds: 5.3 },
    min: { coverShare: 0.017, spawnMinGap: 2.7, spawnPathMin: -1, pickupMinGap: -1 },
  },
  5: {
    max: { strandedNodes: 24, sealedNodes: 0, islands: 13, oneWayLinks: 2, deadEnds: 0, lowNodes: 0, trapNodes: 0, rampsOneWay: 0, rampsBlocked: 0, spawnsBlocked: 0, spawnsOffFloor: 0, spawnsOutside: 0, spawnsOffNav: 0, spawnsStranded: 0, spawnSight: 36, objectivesStranded: 0, ledgesTooHigh: 0, sightMax: 80, sightP90: 76, sightOverCap: 23, outOfBounds: 0, openWallTops: 0, pickupsBad: 0, symmetryMismatch: 0, objectiveSeconds: 9.3 },
    min: { coverShare: 0.196, spawnMinGap: 4, spawnPathMin: 62, pickupMinGap: -1 },
  },
};
