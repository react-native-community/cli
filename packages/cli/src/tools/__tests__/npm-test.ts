import {getTemplateVersion} from '../npm';
import assert from 'assert';

// The registry url is resolved once per module instance, so every registry
// gets its own copy of the module.
function requireNpmWithRegistry(registry: string): typeof import('../npm') {
  jest.resetModules();
  jest.doMock('child_process', () => ({
    ...jest.requireActual('child_process'),
    execSync: () => Buffer.from(`${registry}\n`),
  }));
  return require('../npm');
}

function fetchedUrl(): string {
  return String((global.fetch as jest.Mock).mock.calls[0][0]);
}

let ref: any;

global.fetch = jest.fn();

function fetchReturn(json: any): void {
  assert(global.fetch != null, 'You forgot to backup global.fetch!');
  // @ts-ignore
  global.fetch = jest.fn(() =>
    Promise.resolve({json: () => Promise.resolve(json)}),
  );
}

describe('getTemplateVersion', () => {
  beforeEach(() => {
    ref = global.fetch;
  });
  afterEach(() => {
    global.fetch = ref;
  });

  it('should order matching versions with the most recent first', async () => {
    const VERSION = '0.75.1';
    fetchReturn({
      versions: {
        '3.2.1': {scripts: {version: VERSION}},
        '1.0.0': {scripts: {version: '0.75.0'}},
        '1.2.3': {scripts: {version: VERSION}},
      },
      time: {
        '3.2.1': '2024-08-15T00:00:00.000Z',
        '1.0.0': '2024-08-15T10:10:10.000Z',
        '1.2.3': '2024-08-16T00:00:00.000Z', // Last published version
      },
    });

    expect(await getTemplateVersion(VERSION)).toEqual('1.2.3');
  });

  it('should NOT match if MAJOR.MINOR.PATCH has no exact match', async () => {
    fetchReturn({
      versions: {
        '3.2.1': {scripts: {version: '0.75.1'}},
        '3.2.2': {scripts: {version: '0.75.2'}},
      },
      time: {
        '3.2.1': '2024-08-15T00:00:00.000Z',
        '3.2.2': '2024-08-16T00:00:00.000Z', // Last published version
      },
    });

    expect(await getTemplateVersion('0.75.3')).toEqual(undefined);
  });

  it('should NOT matching when MAJOR.MINOR is not found', async () => {
    fetchReturn({
      versions: {
        '3.2.1': {scripts: {version: '0.75.1'}},
        '3.2.2': {scripts: {version: '0.75.2'}},
      },
      time: {
        '3.2.1': '2024-08-15T00:00:00.000Z',
        '3.2.2': '2024-08-16T00:00:00.000Z', // Last published version
      },
    });

    expect(await getTemplateVersion('0.76.0')).toEqual(undefined);
  });

  it('ignores packages that have weird script version entries', async () => {
    fetchReturn({
      versions: {
        '1': {},
        '2': {scripts: {}},
        '3': {scripts: {version: 'echo "not a semver entry"'}},
        win: {scripts: {version: '0.75.2'}},
      },
      time: {
        '1': '2024-08-14T00:00:00.000Z',
        win: '2024-08-15T00:00:00.000Z',
        // These would normally both beat '3' on time:
        '2': '2024-08-16T00:00:00.000Z',
        '3': '2024-08-16T00:00:00.000Z',
      },
    });

    expect(await getTemplateVersion('0.75.2')).toEqual('win');
  });

  it('support `version` and `reactNativeVersion` entries from npm', async () => {
    fetchReturn({
      versions: {
        '3.2.1': {scripts: {version: '0.75.1'}},
        '3.2.2': {scripts: {reactNativeVersion: '0.75.2'}},
      },
      time: {
        '3.2.1': '2024-08-15T00:00:00.000Z',
        '3.2.2': '2024-08-16T00:00:00.000Z', // Last published version
      },
    });

    expect(await getTemplateVersion('0.75.2')).toEqual('3.2.2');
  });

  it('prefers `reactNativeVersion` over `version` entries from npm', async () => {
    fetchReturn({
      versions: {
        '3.2.1': {scripts: {version: '0.75.1'}},
        '3.2.2': {
          scripts: {
            reactNativeVersion: '0.75.2',
            version: 'should prefer the other one',
          },
        },
      },
      time: {
        '3.2.1': '2024-08-15T00:00:00.000Z',
        '3.2.2': '2024-08-16T00:00:00.000Z', // Last published version
      },
    });

    expect(await getTemplateVersion('0.75.2')).toEqual('3.2.2');
  });
});

describe('npm registry urls', () => {
  beforeEach(() => {
    ref = global.fetch;
  });
  afterEach(() => {
    global.fetch = ref;
    jest.dontMock('child_process');
  });

  it.each([
    ['https://registry.npmjs.org/', 'https://registry.npmjs.org'],
    ['https://registry.npmjs.org', 'https://registry.npmjs.org'],
    [
      'https://example.com/artifactory/api/npm/npm/',
      'https://example.com/artifactory/api/npm/npm',
    ],
    [
      'https://example.com/artifactory/api/npm/npm',
      'https://example.com/artifactory/api/npm/npm',
    ],
  ])(
    'resolves a concrete version against the registry %s',
    async (registry, base) => {
      const {npmResolveConcreteVersion} = requireNpmWithRegistry(registry);
      // @ts-ignore
      global.fetch = jest.fn(() =>
        Promise.resolve({
          status: 200,
          json: () => Promise.resolve({version: '0.80.1'}),
        }),
      );

      expect(await npmResolveConcreteVersion('react-native', 'latest')).toEqual(
        '0.80.1',
      );
      expect(fetchedUrl()).toEqual(`${base}/react-native/latest`);
    },
  );

  it.each([
    ['https://registry.npmjs.org/', 'https://registry.npmjs.org'],
    ['https://registry.npmjs.org', 'https://registry.npmjs.org'],
    [
      'https://example.com/artifactory/api/npm/npm/',
      'https://example.com/artifactory/api/npm/npm',
    ],
    [
      'https://example.com/artifactory/api/npm/npm',
      'https://example.com/artifactory/api/npm/npm',
    ],
  ])(
    'looks up the template metadata in the registry %s',
    async (registry, base) => {
      const npm = requireNpmWithRegistry(registry);
      fetchReturn({
        versions: {'1.2.3': {scripts: {reactNativeVersion: '0.80.1'}}},
        time: {'1.2.3': '2025-06-16T00:00:00.000Z'},
      });

      expect(await npm.getTemplateVersion('0.80.1')).toEqual('1.2.3');
      expect(fetchedUrl()).toEqual(`${base}/@react-native-community/template`);
    },
  );
});
