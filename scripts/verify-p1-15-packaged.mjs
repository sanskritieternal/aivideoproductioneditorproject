#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executablePath = resolve('release/win-unpacked/AI Video Production Editor.exe');
const profilePath = mkdtempSync(join(tmpdir(), 'avpe-p1-15-'));
const resultDir = resolve('docs/ui-audit/results/p1-15-activity/packaged');
const screenshotDir = resolve('docs/ui-audit/screenshots/p1-15-activity/packaged');
mkdirSync(resultDir,{recursive:true}); mkdirSync(screenshotDir,{recursive:true});
const cases=[{id:'desktop-dark',theme:'dark',width:1440,height:900},{id:'minimum-light',theme:'light',width:1024,height:700}];
const now=Date.now();
const tasks=[
 {id:'pack-interrupted',label:'Filming · 3 shots',kind:'video',provider:'VEO Studio',projectId:'pack',workspaceId:'project.filming',originLabel:'Packaged QA · Filming',status:'interrupted',progress:null,message:'Interrupted when the app closed. Return to the source page to retry safely.',error:'Interrupted before completion.',startedAt:now-20000,updatedAt:now-2000,finishedAt:now-2000},
 {id:'pack-done',label:'Export · Review cut',kind:'export',provider:'local',projectId:'pack',workspaceId:'export',originLabel:'Packaged QA · Export',status:'done',progress:1,message:'Export ready',startedAt:now-30000,updatedAt:now-3000,finishedAt:now-3000},
];
let app; let report;
try {
 app=await electron.launch({executablePath,args:[`--user-data-dir=${profilePath}`]});
 const page=await app.firstWindow({timeout:30000}); await page.waitForLoadState('domcontentloaded');
 const results=[];
 for(const c of cases){
  await app.evaluate(({BrowserWindow},s)=>BrowserWindow.getAllWindows()[0]?.setSize(s.width,s.height),c);
  await page.evaluate(({theme,tasks})=>{localStorage.setItem('ui_theme_v1',theme);localStorage.setItem('ui_mode_v1','pro');localStorage.setItem('studio_onboarding_completed_v1','true');localStorage.setItem('assistant_intro_v1','true');localStorage.setItem('recent_projects_v1','[]');localStorage.setItem('studio_task_center_v2',JSON.stringify(tasks));},{theme:c.theme,tasks});
  await page.reload({waitUntil:'domcontentloaded'}); const failures=[];
  const activity=page.locator('button.toolbar-activity'); await activity.waitFor({timeout:60000}); await activity.click();
  const card=page.locator('.status-card--tasks'); await card.waitFor(); const text=await card.innerText();
  for(const value of ['Interrupted','Succeeded','Packaged QA · Filming','Open']) if(!text.includes(value)) failures.push(`missing ${value}`);
  const layout=await page.evaluate(()=>({overflowX:document.documentElement.scrollWidth-innerWidth,taskRows:document.querySelectorAll('.task-row').length}));
  if(layout.overflowX>2) failures.push(`horizontal overflow ${layout.overflowX}px`);
  await page.screenshot({path:resolve(screenshotDir,`${c.id}.png`)}); results.push({...c,layout,failures});
 }
 report={generatedAt:new Date().toISOString(),executablePath,summary:{checks:results.length,failures:results.filter(r=>r.failures.length).length},results};
 if(report.summary.failures) process.exitCode=1;
} finally {if(app) await app.close();rmSync(profilePath,{recursive:true,force:true});}
writeFileSync(resolve(resultDir,'packaged-activity.json'),`${JSON.stringify(report,null,2)}\n`);
console.log(`P1-15 packaged Activity: ${report.summary.checks} layouts, ${report.summary.failures} failures.`);
