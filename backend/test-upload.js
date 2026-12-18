// Use the isolated HTTP test harness for repeatable manual-upload diagnostics.
const { spawnSync } = require('node:child_process');
const run = spawnSync(process.execPath,['test/run-e2e.mjs','logs.e2e-spec'],{cwd:__dirname,stdio:'inherit'});
process.exitCode = run.status ?? 1;
