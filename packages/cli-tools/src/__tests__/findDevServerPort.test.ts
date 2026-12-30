import findDevServerPort from '../findDevServerPort';
import isPackagerRunning from '../isPackagerRunning';
import handlePortUnavailable from '../handlePortUnavailable';
import {logAlreadyRunningBundler} from '../port';

jest.mock('../isPackagerRunning');
jest.mock('../handlePortUnavailable');
jest.mock('../port', () => ({logAlreadyRunningBundler: jest.fn()}));

const mockPackagerStatus = isPackagerRunning as jest.MockedFunction<
  typeof isPackagerRunning
>;
const mockUnavailable = handlePortUnavailable as jest.MockedFunction<
  typeof handlePortUnavailable
>;

beforeEach(() => {
  jest.resetAllMocks();
  mockUnavailable.mockResolvedValue({port: 8082, packager: true});
});

test.each([
  ['POSIX path', '/projects/app', '/projects/app'],
  ['spaces', '/projects/My App', '/projects/My%20App'],
  ['Unicode', '/projects/café', '/projects/caf%C3%A9'],
  ['Windows separators', 'C:\\projects\\app', 'C:/projects/app'],
  ['Windows spaces', 'C:\\projects\\My App', 'C:/projects/My%20App'],
  ['legacy raw Windows header', 'C:\\projects\\app', 'C:\\projects\\app'],
])('reuses Metro for the same project with %s', async (_name, root, header) => {
  mockPackagerStatus.mockResolvedValue({status: 'running', root: header});

  await expect(findDevServerPort(8081, root)).resolves.toEqual({
    port: 8081,
    startPackager: false,
  });
  expect(mockUnavailable).not.toHaveBeenCalled();
  expect(logAlreadyRunningBundler).toHaveBeenCalledWith(8081);
});

test.each(['/projects/other-app', ''])(
  'does not reuse a different or unidentified project root: %s',
  async (root) => {
    mockPackagerStatus.mockResolvedValue({status: 'running', root});

    await expect(findDevServerPort(8081, '/projects/app')).resolves.toEqual({
      port: 8082,
      startPackager: true,
    });
    expect(mockUnavailable).toHaveBeenCalledWith(8081, '/projects/app');
    expect(logAlreadyRunningBundler).not.toHaveBeenCalled();
  },
);

test('starts Metro when the requested port is free', async () => {
  mockPackagerStatus.mockResolvedValue('not_running');

  await expect(findDevServerPort(8081, '/projects/app')).resolves.toEqual({
    port: 8081,
    startPackager: true,
  });
  expect(mockUnavailable).not.toHaveBeenCalled();
});

test('keeps port selection for a non-Metro process', async () => {
  mockPackagerStatus.mockResolvedValue('unrecognized');

  await expect(findDevServerPort(8081, '/projects/app')).resolves.toEqual({
    port: 8082,
    startPackager: true,
  });
  expect(mockUnavailable).toHaveBeenCalledWith(8081, '/projects/app');
});
