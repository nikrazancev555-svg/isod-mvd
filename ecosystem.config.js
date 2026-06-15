module.exports = {
  apps: [{
    name: 'isod-mvd',
    script: 'server.js',
    instances: 2,
    exec_mode: 'cluster',
    watch: false,
    max_memory_restart: '500M',
    env: {
      NODE_ENV: 'development',
      PORT: 3000
    },
    env_production: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: 'logs/err.log',
    out_file: 'logs/out.log',
    log_file: 'logs/combined.log',
    time: true,
    merge_logs: true,
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    kill_timeout: 5000,
    listen_timeout: 3000,
    instances: 'max',
    instance_var: 'INSTANCE_ID',
    node_args: '--max-old-space-size=512',
    cron_restart: '0 4 * * *',
    autorestart: true,
    vizion: true,
    watch_delay: 1000,
    restart_delay: 5000,
    max_restarts: 10,
    min_uptime: 10000,
    exp_backoff_restart_delay: 100
  }],
  deploy: {
    production: {
      user: 'deploy',
      host: 'your-server.com',
      ref: 'origin/main',
      repo: 'git@github.com:yourname/isod-mvd.git',
      path: '/var/www/isod-mvd',
      'post-deploy': 'npm install && npm run init-db && npm run seed && pm2 reload ecosystem.config.js --env production'
    }
  }
};