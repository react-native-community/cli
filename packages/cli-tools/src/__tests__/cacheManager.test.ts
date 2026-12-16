import fs from 'fs';
import path from 'path';
import cacheManager from '../cacheManager';
import {cleanup, getTempDirectory} from '../../../../jest/helpers';

const DIR = getTempDirectory('.react-native-cli/cache');
const mockCacheRoot = getTempDirectory('.react-native-cli/cache-root');

jest.mock('appdirsjs', () => ({
  __esModule: true,
  default: () => ({cache: mockCacheRoot}),
}));
const projectName = 'Project1';
const fullPath = path.join(DIR, projectName);

describe('cacheManager', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  afterEach(() => {
    cleanup(DIR);
    cleanup(mockCacheRoot);
  });

  test('should not remove cache if it does not exist', () => {
    jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    jest.spyOn(fs, 'rmSync').mockImplementation(() => {});

    cacheManager.removeProjectCache(projectName);

    expect(fs.rmSync).not.toHaveBeenCalled();
  });

  test('should remove cache if it exists', () => {
    jest.spyOn(fs, 'existsSync').mockReturnValue(true);
    jest.spyOn(fs, 'rmSync').mockImplementation(() => {});
    jest.spyOn(path, 'resolve').mockReturnValue(fullPath);

    cacheManager.removeProjectCache(projectName);

    expect(fs.rmSync).toHaveBeenCalledWith(fullPath, {recursive: true});
  });

  test('should store a value when the cache file does not exist yet', () => {
    cacheManager.set(projectName, 'dependencies', 'hash');

    expect(cacheManager.get(projectName, 'dependencies')).toBe('hash');
    expect(
      JSON.parse(
        fs.readFileSync(path.join(mockCacheRoot, projectName), 'utf8'),
      ),
    ).toEqual({dependencies: 'hash'});
  });

  test('should store a value right after the cache was removed', () => {
    cacheManager.set(projectName, 'dependencies', 'old');
    cacheManager.set(projectName, 'podfile', 'old');
    cacheManager.removeProjectCache(projectName);

    cacheManager.set(projectName, 'dependencies', 'new');

    expect(cacheManager.get(projectName, 'dependencies')).toBe('new');
    expect(cacheManager.get(projectName, 'podfile')).toBeUndefined();
  });

  test('should keep other keys when a value is updated', () => {
    cacheManager.set(projectName, 'dependencies', 'hash');
    cacheManager.set(projectName, 'podfile', 'podfileHash');
    cacheManager.set(projectName, 'dependencies', 'newHash');

    expect(cacheManager.get(projectName, 'dependencies')).toBe('newHash');
    expect(cacheManager.get(projectName, 'podfile')).toBe('podfileHash');
  });

  test.each(['', '{"dependencies": "ha', 'null', '[]'])(
    'should replace a cache file that holds %p',
    (content) => {
      fs.mkdirSync(mockCacheRoot, {recursive: true});
      fs.writeFileSync(path.join(mockCacheRoot, projectName), content);

      expect(cacheManager.get(projectName, 'dependencies')).toBeUndefined();

      cacheManager.set(projectName, 'dependencies', 'hash');

      expect(cacheManager.get(projectName, 'dependencies')).toBe('hash');
    },
  );
});
