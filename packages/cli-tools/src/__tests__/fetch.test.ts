import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {ReadableStream} from 'stream/web';
import {fetchToTemp} from '../fetch';

const originalFetch = global.fetch;
const fileName = `rncli-fetch-test-${process.pid}.txt`;
const target = path.join(os.tmpdir(), fileName);

afterEach(() => {
  global.fetch = originalFetch;
  fs.rmSync(target, {force: true});
});

function mockBody(body: ReadableStream<Uint8Array>) {
  global.fetch = jest.fn().mockResolvedValue({status: 200, body}) as any;
}

it('resolves with the path once the file is fully written', async () => {
  mockBody(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('hello'));
        controller.close();
      },
    }),
  );

  const result = await fetchToTemp(`https://example.com/${fileName}`);

  expect(result).toBe(target);
  expect(fs.readFileSync(result, 'utf8')).toBe('hello');
});

it('rejects when the download fails mid-stream', async () => {
  mockBody(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('partial'));
        controller.error(new Error('connection reset'));
      },
    }),
  );

  await expect(fetchToTemp(`https://example.com/${fileName}`)).rejects.toThrow(
    'connection reset',
  );
});

it('rejects when the destination cannot be written', async () => {
  fs.mkdirSync(target);
  try {
    mockBody(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('hello'));
          controller.close();
        },
      }),
    );

    await expect(
      fetchToTemp(`https://example.com/${fileName}`),
    ).rejects.toThrow(/EISDIR/);
  } finally {
    fs.rmdirSync(target);
  }
});
