const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Watch MFE packages in the monorepo
config.watchFolders = [path.resolve(monorepoRoot, 'packages')];

// Resolve React/React Native from the app's node_modules so MFE packages share one instance
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];
config.resolver.extraNodeModules = {
  '@voltpulse/shared-types': path.resolve(monorepoRoot, 'packages/shared-types'),
  '@voltpulse/mfe-solar-meter': path.resolve(monorepoRoot, 'packages/mfe-solar-meter'),
  '@voltpulse/mfe-peak-alerts': path.resolve(monorepoRoot, 'packages/mfe-peak-alerts'),
  '@voltpulse/mfe-floor-checklist': path.resolve(monorepoRoot, 'packages/mfe-floor-checklist')
};

module.exports = config;
