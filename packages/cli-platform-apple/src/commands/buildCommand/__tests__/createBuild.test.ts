import path from 'path';
import {Config} from '@react-native-community/cli-types';
import {
  resolvePods,
  syncSwiftPackages,
} from '@react-native-community/cli-config-apple';
import createBuild from '../createBuild';
import {BuildFlags} from '../buildOptions';
import {buildProject} from '../buildProject';
import {getConfiguration} from '../getConfiguration';
import {getXcodeProjectAndDir} from '../getXcodeProjectAndDir';

jest.mock('../buildProject');
jest.mock('../getConfiguration');
jest.mock('../getXcodeProjectAndDir');
jest.mock('../../../tools/getArchitecture');
jest.mock('@react-native-community/cli-config-apple', () => ({
  ...jest.requireActual('@react-native-community/cli-config-apple'),
  resolvePods: jest.fn(),
  syncSwiftPackages: jest.fn(),
}));

const packageRoot = path.resolve(__dirname, '../../../../');
const reactNativePath = '/app/node_modules/react-native';

const spmCtx = {
  root: packageRoot,
  reactNativePath,
  project: {
    ios: {
      sourceDir: packageRoot,
      automaticPodsInstallation: false,
      buildSystem: 'spm',
    },
  },
  dependencies: {},
} as unknown as Config;

function buildArgs(overrides: Partial<BuildFlags> = {}): BuildFlags {
  return {
    interactive: false,
    onlyPods: false,
    forcePods: false,
    ...overrides,
  } as BuildFlags;
}

describe('createBuild Swift Package Manager sync', () => {
  let chdirSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    chdirSpy = jest.spyOn(process, 'chdir').mockImplementation(() => {});
    (getXcodeProjectAndDir as jest.Mock).mockReturnValue({
      xcodeProject: {name: 'Demo', isWorkspace: false},
      sourceDir: packageRoot,
    });
    (getConfiguration as jest.Mock).mockResolvedValue({
      mode: 'Debug',
      scheme: 'Demo',
    });
    (buildProject as jest.Mock).mockResolvedValue('');
  });

  afterEach(() => {
    chdirSpy.mockRestore();
  });

  test('syncs Swift packages before resolving the Xcode project, even without automatic pods installation', async () => {
    await createBuild({platformName: 'ios'})([], spmCtx, buildArgs());

    expect(syncSwiftPackages).toHaveBeenCalledWith({
      sourceDir: packageRoot,
      reactNativePath,
      buildSystem: 'spm',
    });
    expect(
      (syncSwiftPackages as jest.Mock).mock.invocationCallOrder[0],
    ).toBeLessThan(
      (getXcodeProjectAndDir as jest.Mock).mock.invocationCallOrder[0],
    );
  });

  test('--only-pods does not sync Swift packages', async () => {
    await createBuild({platformName: 'ios'})(
      [],
      spmCtx,
      buildArgs({onlyPods: true}),
    );

    expect(resolvePods).toHaveBeenCalled();
    expect(syncSwiftPackages).not.toHaveBeenCalled();
  });
});
