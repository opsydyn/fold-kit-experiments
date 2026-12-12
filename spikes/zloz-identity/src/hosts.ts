/**
 * The agent hostnames the spike stage serves, each a Custom Domain on its Worker. Alchemy
 * owns them: a deploy detaches any Custom Domain on the Worker that is not declared, so an
 * agent's host is added here, then deployed, after `zid register` and the preflight.
 *
 * Never remove an entry. A retired agent keeps serving its document, and a hostname that
 * leaves this list could be attached elsewhere and take over the DID.
 */
export const agentHosts: ReadonlyArray<string> = [
  // 2026-12-05: the spike's probe agent, for the public resolver check.
  'probe--spike--zid.opsydyn.xyz',
];
