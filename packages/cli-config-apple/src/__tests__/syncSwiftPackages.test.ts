import path from 'path';
import execa from 'execa';
import {CLIError, logger} from '@react-native-community/cli-tools';
import {writeFiles, getTempDirectory, cleanup} from '../../../../jest/helpers';
import syncSwiftPackages from '../tools/syncSwiftPackages';

jest.mock('execa', () => jest.fn());

const DIR = getTempDirectory('sync_swift_packages_test');
const reactNativePath = path.join(DIR, 'node_modules/react-native');
const sourceDir = path.join(DIR, 'ios');
const scriptPath = path.join(reactNativePath, 'scripts/setup-apple-spm.js');

const mockScriptExit = (exitCode: number) =>
  (execa as unknown as jest.Mock).mockResolvedValue({exitCode, all: 'output'});

beforeEach(() => {
  cleanup(DIR);
  jest.resetAllMocks();
  writeFiles(DIR, {'node_modules/react-native/scripts/setup-apple-spm.js': ''});
});

afterAll(() => cleanup(DIR));

it('does nothing for CocoaPods projects', async () => {
  await syncSwiftPackages({
    sourceDir,
    reactNativePath,
    buildSystem: 'cocoapods',
  });

  expect(execa).not.toHaveBeenCalled();
});

it('does nothing when React Native has no setup-apple-spm script', async () => {
  cleanup(DIR);

  await syncSwiftPackages({sourceDir, reactNativePath, buildSystem: 'spm'});

  expect(execa).not.toHaveBeenCalled();
  expect(logger.debug).toHaveBeenCalled();
});

it('runs the sync script with the current Node binary in the source directory', async () => {
  mockScriptExit(0);

  await syncSwiftPackages({sourceDir, reactNativePath, buildSystem: 'spm'});

  expect(execa).toHaveBeenCalledWith(
    process.execPath,
    [scriptPath, 'sync'],
    expect.objectContaining({cwd: sourceDir}),
  );
  expect(logger.warn).not.toHaveBeenCalled();
});

it('throws when the script reports a problem only the user can fix (exit 2)', async () => {
  mockScriptExit(2);

  await expect(
    syncSwiftPackages({sourceDir, reactNativePath, buildSystem: 'spm'}),
  ).rejects.toBeInstanceOf(CLIError);
});

it('warns and continues when the script fails for another reason', async () => {
  mockScriptExit(1);

  await expect(
    syncSwiftPackages({sourceDir, reactNativePath, buildSystem: 'spm'}),
  ).resolves.toBeUndefined();
  expect(logger.warn).toHaveBeenCalled();
});

it('runs the sync script through a shell that loads .xcode.env when React Native provides with-environment.sh', async () => {
  writeFiles(DIR, {
    'node_modules/react-native/scripts/xcode/with-environment.sh': '',
  });
  mockScriptExit(0);

  await syncSwiftPackages({sourceDir, reactNativePath, buildSystem: 'spm'});

  expect(execa).toHaveBeenCalledWith(
    '/bin/sh',
    ['-c', expect.any(String)],
    expect.objectContaining({
      cwd: sourceDir,
      env: expect.objectContaining({
        SRCROOT: sourceDir,
        RN_SYNC_SCRIPT: scriptPath,
      }),
    }),
  );
});
