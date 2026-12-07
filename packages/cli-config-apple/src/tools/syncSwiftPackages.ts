import fs from 'fs';
import path from 'path';
import execa from 'execa';
import {CLIError, getLoader, logger} from '@react-native-community/cli-tools';
import type {AppleBuildSystem} from '@react-native-community/cli-types';

interface SyncSwiftPackagesOptions {
  sourceDir: string;
  reactNativePath: string;
  buildSystem?: AppleBuildSystem;
}

/** `setup-apple-spm.js` exits with this code when only a terminal command can fix the problem. */
const USER_ACTION_REQUIRED = 2;

/**
 * Mirrors the sync step of the build phase that React Native's
 * `generate-spm-xcodeproj.js` adds, so `.xcode.env` and `.xcode.env.local`
 * pick the same Node binary and environment as Xcode does. Paths come in as
 * environment variables so they are never parsed as shell code.
 */
const SYNC_WITH_XCODE_ENVIRONMENT = `
if [ -z "\${NODE_BINARY:-}" ]; then
  if [ -f "$SRCROOT/.xcode.env" ]; then
    . "$SRCROOT/.xcode.env"
  fi
  if [ -f "$SRCROOT/.xcode.env.local" ]; then
    . "$SRCROOT/.xcode.env.local"
  fi
fi
export PODS_ROOT="\${PODS_ROOT:-$SRCROOT}"
. "$RN_WITH_ENVIRONMENT"
cd "$SRCROOT" && exec "\${NODE_BINARY:-$RN_DEFAULT_NODE_BINARY}" "$RN_SYNC_SCRIPT" sync
`;

function runSync(script: string, sourceDir: string, reactNativePath: string) {
  const options = {cwd: sourceDir, all: true, reject: false} as const;
  const withEnvironment = path.join(
    reactNativePath,
    'scripts',
    'xcode',
    'with-environment.sh',
  );

  if (!fs.existsSync(withEnvironment)) {
    return execa(process.execPath, [script, 'sync'], options);
  }

  return execa('/bin/sh', ['-c', SYNC_WITH_XCODE_ENVIRONMENT], {
    ...options,
    env: {
      SRCROOT: sourceDir,
      RN_WITH_ENVIRONMENT: withEnvironment,
      RN_SYNC_SCRIPT: script,
      RN_DEFAULT_NODE_BINARY: process.execPath,
      // with-environment.sh sources find-node-for-xcode.sh from here when no node is on PATH.
      REACT_NATIVE_PATH: reactNativePath,
    },
  });
}

/**
 * Runs React Native's Swift package sync before Xcode reads the package list,
 * so that Xcode's own sync build phase finds it up to date. Without this, the
 * first build after adding or removing a native module fails.
 */
async function syncSwiftPackages({
  sourceDir,
  reactNativePath,
  buildSystem,
}: SyncSwiftPackagesOptions): Promise<void> {
  if (buildSystem !== 'spm') {
    return;
  }

  const script = path.join(reactNativePath, 'scripts', 'setup-apple-spm.js');
  if (!fs.existsSync(script)) {
    logger.debug(
      `Skipping Swift package sync: ${script} does not exist in this React Native version.`,
    );
    return;
  }

  const loader = getLoader('Syncing Swift packages...').start();
  const {exitCode, all = ''} = await runSync(
    script,
    sourceDir,
    reactNativePath,
  );

  if (exitCode === 0) {
    loader.succeed();
    logger.debug(all);
    return;
  }

  loader.fail();
  logger.log(all);

  if (exitCode === USER_ACTION_REQUIRED) {
    throw new CLIError('Syncing Swift packages failed. See the output above.');
  }

  logger.warn(
    'Syncing Swift packages failed. The build may use an outdated list of native modules.',
  );
}

export default syncSwiftPackages;
