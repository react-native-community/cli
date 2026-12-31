/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import fs from 'fs';
import path from 'path';
import {ApplePlatform} from '../types';
import findXcodeProject from './findXcodeProject';

/**
 * Written by `react-native spm` (React Native 0.87+) inside the `.xcodeproj`
 * bundle it migrated to Swift Package Manager, and removed by
 * `react-native spm deinit`.
 */
const SPM_INJECTED_MARKER = '.spm-injected.json';

/**
 * Returns the folder holding a Swift Package Manager Xcode project.
 * Unmigrated projects require an explicit Swift Package Manager opt-in.
 */
export default function findSpmProjectDir(
  cwd: string,
  platformName: ApplePlatform,
  {requireMarker = true, exactDirectory = false} = {},
): string | null {
  const searchDirs =
    exactDirectory || path.basename(cwd) === platformName
      ? [cwd]
      : [path.join(cwd, platformName), cwd];

  return searchDirs.find((dir) => isSpmProjectDir(dir, requireMarker)) ?? null;
}

function isSpmProjectDir(dir: string, requireMarker: boolean): boolean {
  let entries: string[];
  try {
    entries = fs.readdirSync(dir);
  } catch {
    return false;
  }

  if (!requireMarker) {
    return findXcodeProject(entries) !== null;
  }

  return entries.some(
    (entry) =>
      entry.endsWith('.xcodeproj') &&
      fs.existsSync(path.join(dir, entry, SPM_INJECTED_MARKER)),
  );
}
