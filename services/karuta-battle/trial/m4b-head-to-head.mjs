import trial, { AdmissionDO, RoomDO } from './m4b-ingress.mjs';
import { HEAD_TO_HEAD_PROFILE } from '../admission-do.mjs';
import { battleResponse } from '../gateway.mjs';

export { AdmissionDO, RoomDO };

export default {
  fetch(request, env) {
    if (env.M4_B_TRIAL_PROFILE !== HEAD_TO_HEAD_PROFILE) {
      return battleResponse(503, { code: 'SERVICE_UNAVAILABLE' });
    }
    return trial.fetch(request, env);
  },
};
