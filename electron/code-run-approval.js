/**
 * The green-screen and surface-map tools run code from a folder the user (or an agent) names. A native window the agent
 * cannot answer shows the folder and the command first (audit F-0152): every time when an agent asked, and every time
 * something is installed; otherwise once per folder and command.
 */
const { describeLaunch } = require('./comfyui-launch-approval');

const createCodeGate = ({ ask, store }) => async ({ tool, launch, byAgent, always }) => {
  if (!byAgent && !always && store.isApproved(launch)) return true;
  const allowed = await ask({
    message: byAgent ? `An agent wants to run ${tool} code on your computer.` : `The editor wants to run ${tool} code on your computer.`,
    detail: `${describeLaunch(launch)}\n\nThe code in that folder runs with your rights. Only allow it if you know where the folder came from.`,
  });
  if (allowed) store.approve(launch);
  return allowed;
};

module.exports = { createCodeGate };
