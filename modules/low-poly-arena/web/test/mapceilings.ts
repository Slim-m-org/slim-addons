// Each map's validator numbers, pinned exactly: `max` ones are ceilings and `min` ones floors, and any change edits this table in the same PR.
export interface Ceilings { max: Record<string, number>; min: Record<string, number> }

export const CEILINGS: Record<number, Ceilings> = {
  0: {
    max: { boxes: 1089, navNodes: 1165, strandedNodes: 167, islands: 53, lowNodes: 28, deadEnds: 0, oneWayLinks: 156, spawnsStranded: 0, spawnsOffNav: 0, spawnsOutside: 0, spawnsOffFloor: 0, spawnsBlocked: 0, spawnSight: 0, objectivesStranded: 0, pickupsBad: 0, ledgesTooHigh: 108, ledgesJump: 40, sealedNodes: 48, rampsBlocked: 0, rampsOneWay: 0, trapNodes: 0, outOfBounds: 0, openWallTops: 0, sightMax: 85, sightP90: 76, sightOverCap: 25, symmetryMismatch: 0 },
    min: { mainNodes: 998, coverShare: 0.559, spawnMinGap: 10, spawnPathMin: -1, pickupMinGap: 9 },
  },
  1: {
    max: { boxes: 1204, navNodes: 2427, strandedNodes: 59, islands: 40, lowNodes: 0, deadEnds: 2, oneWayLinks: 263, spawnsStranded: 0, spawnsOffNav: 0, spawnsOutside: 0, spawnsOffFloor: 0, spawnsBlocked: 0, spawnSight: 0, objectivesStranded: 0, pickupsBad: 0, ledgesTooHigh: 51, ledgesJump: 49, sealedNodes: 28, rampsBlocked: 0, rampsOneWay: 0, trapNodes: 0, outOfBounds: 0, openWallTops: 0, sightMax: 130, sightP90: 130, sightOverCap: 0, symmetryMismatch: 0 },
    min: { mainNodes: 2368, coverShare: 0.014, spawnMinGap: 28.28, spawnPathMin: -1, pickupMinGap: 76.84 },
  },
  2: {
    max: { boxes: 1173, navNodes: 1174, strandedNodes: 252, islands: 56, lowNodes: 6, deadEnds: 17, oneWayLinks: 37, spawnsStranded: 0, spawnsOffNav: 0, spawnsOutside: 0, spawnsOffFloor: 0, spawnsBlocked: 0, spawnSight: 0, objectivesStranded: 0, pickupsBad: 1, ledgesTooHigh: 107, ledgesJump: 267, sealedNodes: 55, rampsBlocked: 0, rampsOneWay: 0, trapNodes: 4, outOfBounds: 0, openWallTops: 0, sightMax: 54, sightP90: 45, sightOverCap: 0, symmetryMismatch: 0 },
    min: { mainNodes: 922, coverShare: 0.595, spawnMinGap: 4.03, spawnPathMin: -1, pickupMinGap: 8.96 },
  },
  3: {
    max: { boxes: 1204, navNodes: 2917, strandedNodes: 53, islands: 3, lowNodes: 0, deadEnds: 0, oneWayLinks: 62, spawnsStranded: 0, spawnsOffNav: 0, spawnsOutside: 0, spawnsOffFloor: 0, spawnsBlocked: 0, spawnSight: 0, objectivesStranded: 0, pickupsBad: 0, ledgesTooHigh: 0, ledgesJump: 68, sealedNodes: 0, rampsBlocked: 0, rampsOneWay: 6, trapNodes: 53, outOfBounds: 0, openWallTops: 0, sightMax: 83, sightP90: 74, sightOverCap: 272, symmetryMismatch: 0, objectiveSeconds: 7 },
    min: { mainNodes: 2864, coverShare: 0.033, spawnMinGap: 1.44, spawnPathMin: -1, pickupMinGap: -1 },
  },
  4: {
    max: { boxes: 557, navNodes: 3003, strandedNodes: 0, islands: 0, lowNodes: 0, deadEnds: 1, oneWayLinks: 11, spawnsStranded: 0, spawnsOffNav: 0, spawnsOutside: 0, spawnsOffFloor: 0, spawnsBlocked: 0, spawnSight: 0, objectivesStranded: 0, pickupsBad: 0, ledgesTooHigh: 0, ledgesJump: 144, sealedNodes: 0, rampsBlocked: 0, rampsOneWay: 0, trapNodes: 0, outOfBounds: 0, openWallTops: 0, sightMax: 84, sightP90: 77, sightOverCap: 480, symmetryMismatch: 0, objectiveSeconds: 5.3 },
    min: { mainNodes: 3003, coverShare: 0.017, spawnMinGap: 2.7, spawnPathMin: -1, pickupMinGap: -1 },
  },
  5: {
    max: { boxes: 48, navNodes: 975, strandedNodes: 24, islands: 13, lowNodes: 0, deadEnds: 0, oneWayLinks: 2, spawnsStranded: 0, spawnsOffNav: 0, spawnsOutside: 0, spawnsOffFloor: 0, spawnsBlocked: 0, spawnSight: 36, objectivesStranded: 0, pickupsBad: 0, ledgesTooHigh: 0, ledgesJump: 0, sealedNodes: 0, rampsBlocked: 0, rampsOneWay: 0, trapNodes: 0, outOfBounds: 0, openWallTops: 0, sightMax: 80, sightP90: 76, sightOverCap: 23, symmetryMismatch: 0, objectiveSeconds: 9.3 },
    min: { mainNodes: 951, coverShare: 0.196, spawnMinGap: 4, spawnPathMin: 62, pickupMinGap: -1 },
  },
  6: {
    max: { boxes: 870, navNodes: 2460, strandedNodes: 68, islands: 31, lowNodes: 0, deadEnds: 7, oneWayLinks: 18, spawnsStranded: 0, spawnsOffNav: 0, spawnsOutside: 0, spawnsOffFloor: 0, spawnsBlocked: 0, spawnSight: 0, objectivesStranded: 0, pickupsBad: 0, ledgesTooHigh: 0, ledgesJump: 78, sealedNodes: 0, rampsBlocked: 0, rampsOneWay: 0, trapNodes: 0, outOfBounds: 0, openWallTops: 0, sightMax: 82, sightP90: 62, sightOverCap: 3, symmetryMismatch: 0, objectiveSeconds: 21.3 },
    min: { mainNodes: 2392, coverShare: 0.187, spawnMinGap: 4, spawnPathMin: 124, pickupMinGap: -1 },
  },
};
