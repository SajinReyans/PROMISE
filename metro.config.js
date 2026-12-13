const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Worker worktrees live under .claude/worktrees; keep Metro from crawling them.
config.resolver.blockList = [/[\\/]\.claude[\\/]worktrees[\\/].*/];

module.exports = config;
