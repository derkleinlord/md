const path = require('node:path');

const projectRoot = __dirname;
const common = {
  cwd: projectRoot,
  interpreter: 'node',
  node_args: '--env-file=.env',
  autorestart: true,
  time: true,
  max_restarts: 10,
  restart_delay: 3000,
};

module.exports = {
  apps: [
    {
      ...common,
      name: 'witch-town-backend',
      script: path.join(projectRoot, 'apps/backend/dist/server.js'),
      max_memory_restart: '500M',
    },
    {
      ...common,
      name: 'witch-town-collaboration',
      script: path.join(projectRoot, 'apps/collaboration/dist/server.js'),
      max_memory_restart: '350M',
    },
    {
      ...common,
      name: 'witch-town-worker',
      script: path.join(projectRoot, 'apps/worker/dist/worker.js'),
      max_memory_restart: '250M',
    },
  ],
};
