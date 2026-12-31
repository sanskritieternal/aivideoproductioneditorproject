// A lasting id for a project, kept in project.json (plan 109). The main process gives it, so a Save As into another folder
// gets its own id even though the page carries every other saved key across.
const fs = require('fs');
const { randomUUID } = require('crypto');

const idOnDisk = (projectFile) => {
  try { return JSON.parse(fs.readFileSync(projectFile, 'utf8')).projectId || null; } catch (error) { return error.code === 'ENOENT' ? undefined : null; }
};

/** The project with the id its folder already has, or a new one. An unreadable file keeps the id the page sent. */
const withProjectId = (projectFile, project) => {
  const saved = idOnDisk(projectFile);
  const projectId = saved || (saved === null && project.projectId) || `prj-${randomUUID()}`;
  return { ...project, projectId };
};

module.exports = { idOnDisk, withProjectId };
