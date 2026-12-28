/**
 * Where an autonomous run puts its pictures and clips (APP-1142). They used to go into one Output folder every time, so a second run (or a run
 * that had filmed the wrong project) left its files next to the new ones. Each run now gets a folder of its own inside Output, named by the
 * time it finished; nothing from an earlier run is touched or mixed in, and the newest report stays in Output itself.
 */
export const outputRunFolder = (outputDir: string, finishedAt: Date): string => {
  const pad = (value: number) => String(value).padStart(2, '0');
  const stamp = `${finishedAt.getFullYear()}-${pad(finishedAt.getMonth() + 1)}-${pad(finishedAt.getDate())}_${pad(finishedAt.getHours())}-${pad(finishedAt.getMinutes())}-${pad(finishedAt.getSeconds())}`;
  return `${outputDir.replace(/[\\/]+$/, '')}/run_${stamp}`;
};
