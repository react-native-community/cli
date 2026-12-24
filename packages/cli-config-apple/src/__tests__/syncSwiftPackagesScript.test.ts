import fs from 'fs';
import path from 'path';
import {CLIError, logger} from '@react-native-community/cli-tools';
import {writeFiles, getTempDirectory, cleanup} from '../../../../jest/helpers';
import syncSwiftPackages from '../tools/syncSwiftPackages';

const DIR = getTempDirectory('sync_swift_packages_script_test');
const reactNativePath = path.join(DIR, 'node_modules/react-native');
const sourceDir = path.join(DIR, 'ios');
const reportPath = path.join(DIR, 'report.json');

const STUB_SYNC_SCRIPT = `
const fs = require('fs');
const path = require('path');
const exitCode = Number(fs.readFileSync(path.join(__dirname, 'exit-code'), 'utf8'));
fs.writeFileSync(${JSON.stringify(reportPath)}, JSON.stringify({
  argv: process.argv.slice(2),
  cwd: process.cwd(),
  marker: process.env.XCODE_ENV_MARKER || null,
  appEnv: process.env.APP_ENV_MARKER || null,
  appEnvLocal: process.env.APP_ENV_LOCAL_MARKER || null,
  podsRoot: process.env.PODS_ROOT || null,
}));
process.exit(exitCode);
`;

function setUp(exitCode: number, {withEnvironment = true} = {}) {
  writeFiles(DIR, {
    'ios/.keep': '',
    'node_modules/react-native/scripts/exit-code': String(exitCode),
    'node_modules/react-native/scripts/setup-apple-spm.js': STUB_SYNC_SCRIPT,
    ...(withEnvironment && {
      'node_modules/react-native/scripts/xcode/with-environment.sh':
        'export XCODE_ENV_MARKER=sourced\n',
    }),
  });
}

const readReport = () => JSON.parse(fs.readFileSync(reportPath, 'utf8'));
const sync = () =>
  syncSwiftPackages({sourceDir, reactNativePath, buildSystem: 'spm'});

beforeEach(() => {
  cleanup(DIR);
  jest.clearAllMocks();
});

afterAll(() => cleanup(DIR));

it('loads the Xcode environment before a successful sync', async () => {
  setUp(0);

  await expect(sync()).resolves.toBeUndefined();

  expect(readReport()).toMatchObject({
    argv: ['sync'],
    cwd: fs.realpathSync(sourceDir),
    marker: 'sourced',
  });
  expect(logger.warn).not.toHaveBeenCalled();
});

describe('without NODE_BINARY in the environment', () => {
  const {NODE_BINARY} = process.env;

  beforeEach(() => {
    delete process.env.NODE_BINARY;
  });

  afterEach(() => {
    if (NODE_BINARY !== undefined) {
      process.env.NODE_BINARY = NODE_BINARY;
    }
  });

  it("loads the app's .xcode.env and .xcode.env.local like Xcode's sync phase", async () => {
    setUp(0);
    writeFiles(DIR, {
      'ios/.xcode.env': 'export APP_ENV_MARKER=env\n',
      'ios/.xcode.env.local': 'export APP_ENV_LOCAL_MARKER=local\n',
    });

    await expect(sync()).resolves.toBeUndefined();

    expect(readReport()).toMatchObject({
      appEnv: 'env',
      appEnvLocal: 'local',
      marker: 'sourced',
    });
  });
});

describe('with PODS_ROOT in the environment', () => {
  const {PODS_ROOT} = process.env;

  afterEach(() => {
    if (PODS_ROOT === undefined) {
      delete process.env.PODS_ROOT;
    } else {
      process.env.PODS_ROOT = PODS_ROOT;
    }
  });

  it('keeps it', async () => {
    process.env.PODS_ROOT = path.join(DIR, 'Pods');
    setUp(0);

    await sync();

    expect(readReport().podsRoot).toBe(path.join(DIR, 'Pods'));
  });
});

it('warns and continues when the sync fails for another reason (exit 1)', async () => {
  setUp(1);

  await expect(sync()).resolves.toBeUndefined();

  expect(readReport().marker).toBe('sourced');
  expect(logger.warn).toHaveBeenCalled();
});

it('throws when the sync reports a problem only the user can fix (exit 2)', async () => {
  setUp(2);

  await expect(sync()).rejects.toBeInstanceOf(CLIError);
});

it('runs the sync with the current Node binary when with-environment.sh is missing', async () => {
  setUp(0, {withEnvironment: false});

  await expect(sync()).resolves.toBeUndefined();

  expect(readReport()).toMatchObject({argv: ['sync'], marker: null});
  expect(logger.warn).not.toHaveBeenCalled();
});
