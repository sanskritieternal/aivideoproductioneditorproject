const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

// relativePath here comes from the renderer, which an agent (MCP tools) or a project opened
// from elsewhere can influence — path.join alone does not stop '../../../etc/passwd'-style
// traversal out of the project folder. Every handler that reads/writes/deletes by relativePath
// must resolve through this first instead of joining the paths directly.
const isOutside = (root, candidate) => {
  const relation = path.relative(root, candidate);
  return relation === '..' || relation.startsWith(`..${path.sep}`) || path.isAbsolute(relation);
};

const nearestExistingRealPath = (target) => {
  let current = target;
  const tail = [];
  while (true) {
    try {
      const real = fs.realpathSync(current);
      return tail.length > 0 ? path.join(real, ...tail.reverse()) : real;
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return null;
      tail.push(path.basename(current));
      current = parent;
    }
  }
};

const resolveProjectPath = (rootPath, relativePath) => {
  const resolvedRoot = path.resolve(rootPath);
  const target = path.resolve(resolvedRoot, relativePath);
  if (isOutside(resolvedRoot, target)) {
    throw new Error(`Path "${relativePath}" escapes the project folder.`);
  }
  const realRoot = nearestExistingRealPath(resolvedRoot);
  const realTarget = nearestExistingRealPath(target);
  if (realRoot && realTarget && isOutside(realRoot, realTarget)) {
    throw new Error(`Path "${relativePath}" escapes the project folder via a symbolic link.`);
  }
  return target;
};

// Used when loading project.json back from disk, so relativePath here can come from a project
// file received from someone else, not just this app's own writes. A crafted mediaItem/reference
// path like '../../../../Users/x/.ssh/id_rsa' would otherwise resolve to a real file outside the
// project, get handed to the renderer as this "media item"'s url, and — if the user ever runs an
// AI action on it — have its contents read and sent to whatever provider is configured. Falls
// back to an empty URL (callers already treat a falsy path as "no media") instead of throwing,
// so one bad reference doesn't fail loading the rest of the project.
const toFileUrl = (rootPath, relativePath) => {
  try {
    return pathToFileURL(resolveProjectPath(rootPath, relativePath)).toString();
  } catch {
    return '';
  }
};

module.exports = { resolveProjectPath, toFileUrl };
