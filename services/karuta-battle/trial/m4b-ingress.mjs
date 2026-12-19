import { trialObjectStub } from '../trial-do-stub.mjs';
import isolated, { accessAllowed, AdmissionDO, RoomDO } from '../m4b-ingress.mjs';
import { battleResponse } from '../gateway.mjs';

export { AdmissionDO, RoomDO };

// This entry point is selected by the browser trial configuration, never by optional bindings.
export default {
  async fetch(request, env) {
    if (typeof env.ASSETS?.fetch !== 'function' || env.LOCAL_HYAKUNIN_DECK === '1' ||
        env.M4_B_DIRECT_STOP !== '1' || ![env.M4_B_TRIAL_ID].every(
          value => typeof value === 'string' && value.length > 0 && value.trim() === value
        )) return battleResponse(503, { code: 'SERVICE_UNAVAILABLE' });
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/_trial/')) return isolated.fetch(request, env);
    if (url.protocol !== 'https:' || url.origin !== env.M4_B_OPERATOR_ORIGIN ||
        request.headers.get('Host') !== url.host || request.headers.get('Origin') !== url.origin ||
        url.search || request.method !== 'POST') return battleResponse(404, { code: 'NOT_FOUND' });
    const { M4_B_OPERATOR_AUDIENCE: audience, M4_B_OPERATOR_SUBJECT: subject, M4_B_ACCESS_AUDIENCE: gameAudience } = env;
    if (typeof audience !== 'string' || !audience.trim() || audience.trim() !== audience ||
        typeof gameAudience !== 'string' || !gameAudience.trim() || gameAudience.trim() !== gameAudience ||
        audience === gameAudience ||
        typeof subject !== 'string' || !subject.trim() || subject.trim() !== subject ||
        !await accessAllowed(request.headers.get('Cf-Access-Jwt-Assertion'),
          { ...env, M4_B_ACCESS_AUDIENCE: audience }, subject)) {
      return battleResponse(403, { code: 'OPERATOR_REQUIRED' });
    }
    const admission = trialObjectStub(env, 'ADMISSION', 'admission-v1');
    try {
      if (url.pathname === '/_trial/status') return battleResponse(200, await admission.stopStatus());
      if (url.pathname === '/_trial/arm') {
        const result = await admission.armTrial();
        return result ? battleResponse(200, result) : battleResponse(409, { code: 'LEASE_NOT_ARMED' });
      }
      if (url.pathname === '/_trial/stop') {
        const result = await admission.stopTrial({ trialId: env.M4_B_TRIAL_ID, mode: 'emergency',
          operationId: crypto.randomUUID().replaceAll('-', ''), expiresAt: Date.now() + 60_000 });
        if (result) return battleResponse(202, result);
        return battleResponse(503, { code: 'STOP_NOT_CONFIRMED' });
      }
      return battleResponse(404, { code: 'NOT_FOUND' });
    } catch {
      return battleResponse(503, { code: 'OPERATION_NOT_CONFIRMED' });
    }
  },
};
