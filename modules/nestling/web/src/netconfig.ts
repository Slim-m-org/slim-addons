import { friendlyBye, utf8Length, type NetConfig } from '../../../../web-shared/src/net.ts';
import { MAX_FRAME, SEND_BUDGET_PER_SEC } from './consts.ts';
import { cut } from '../../../../web-shared/src/util.ts';

export const NET_CONFIG: NetConfig = {
  maxFrame: MAX_FRAME,
  sendBudgetPerSec: SEND_BUDGET_PER_SEC,
  clipName: cut,
  byeText: friendlyBye,
  statMeasure: utf8Length,
};
