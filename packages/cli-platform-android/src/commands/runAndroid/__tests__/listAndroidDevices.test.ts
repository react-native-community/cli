import {execFileSync} from 'child_process';
import {prompt} from '@react-native-community/cli-tools';
import adb from '../adb';
import listAndroidDevices from '../listAndroidDevices';

jest.mock('child_process', () => ({
  ...jest.requireActual('child_process'),
  execFileSync: jest.fn(),
}));
jest.mock('@react-native-community/cli-tools', () => ({
  ...jest.requireActual('@react-native-community/cli-tools'),
  prompt: jest.fn(),
}));
jest.mock('../getAdbPath', () => () => '/path with spaces/adb');
jest.mock('../tryLaunchEmulator', () => ({getEmulators: () => []}));

describe('listAndroidDevices', () => {
  it('names connected devices without using a shell', async () => {
    jest.spyOn(adb, 'getDevices').mockReturnValue(['R58M123ABC', 'emulator-1']);
    (execFileSync as jest.Mock).mockImplementation((_adb, args) =>
      Buffer.from(args.includes('getprop') ? 'SM-G991B\r\n' : 'Pixel_8\r\nOK'),
    );
    (prompt as jest.Mock).mockImplementation(({choices}) => ({
      device: choices.map((choice: {value: unknown}) => choice.value),
    }));

    expect(await listAndroidDevices()).toEqual([
      {
        deviceId: 'R58M123ABC',
        readableName: 'SM-G991B',
        type: 'phone',
        connected: true,
      },
      {
        deviceId: 'emulator-1',
        readableName: 'Pixel_8',
        type: 'emulator',
        connected: true,
      },
    ]);
    expect(execFileSync).toHaveBeenCalledWith('/path with spaces/adb', [
      '-s',
      'R58M123ABC',
      'shell',
      'getprop',
      'ro.product.model',
    ]);
  });
});
