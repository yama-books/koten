const maxAge = 120_000;

export function validTrialStop(command, trialId, now) {
  return !!trialId && command?.trialId === trialId &&
    (command.mode === 'drain' || command.mode === 'emergency') &&
    typeof command.operationId === 'string' && /^[a-f0-9]{32}$/.test(command.operationId) &&
    Number.isSafeInteger(command.expiresAt) && now < command.expiresAt && command.expiresAt <= now + maxAge;
}

export async function consumeTrialStop(batch, env) {
  // The producer is the provider control plane, not the application's HTTP entry point.
  if (batch.queue !== env.M4_B_STOP_QUEUE || !env.M4_B_TRIAL_ID) return;
  for (const message of batch.messages) {
    if (!validTrialStop(message.body, env.M4_B_TRIAL_ID, Date.now())) continue;
    const result = await env.ADMISSION.getByName('admission-v1').stopTrial(message.body);
    if (result) console.log('trial stop', message.body.operationId, result.mode, result.pendingRooms);
  }
}
