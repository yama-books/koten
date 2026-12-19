export const HEAD_TO_HEAD_PROFILE = 'head-to-head';

// The trial owns the stop delivery retry budget. Count one transport attempt per
// call, including Room's reverse RPC. The pinned runtime is checked separately.
export function trialObjectStub(env, binding, name) {
  const namespace = env[binding];
  if (env.M4_B_TRIAL_PROFILE === HEAD_TO_HEAD_PROFILE) {
    return namespace.getByName(name, { retry: { maxRetries: 0 } });
  }
  return namespace.getByName(name);
}
