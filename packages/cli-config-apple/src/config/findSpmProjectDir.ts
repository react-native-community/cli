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

/**
 * Written by `react-native spm` (React Native 0.87+) inside the `.xcodeproj`
 * bundle it migrated to Swift Package Manager, and removed by
 * `react-native spm deinit`.
 */
const SPM_INJECTED_MARKER = '.spm-injected.json';

/**
 * Finds the SwiftPM Xcode project directory, allowing a project without a
 * migration marker only when SwiftPM has been explicitly selected.
 */
export default function findSpmProjectDir(
  cwd: string,
  platformName: ApplePlatform,
  allowUnmarked = false,
): string | null {
  const searchDirs =
    path.basename(cwd) === platformName
      ? [cwd]
      : [path.join(cwd, platformName), cwd];

  return (
    searchDirs.find((dir) => hasXcodeProjectFile(dir, SPM_INJECTED_MARKER)) ??
    (allowUnmarked
      ? searchDirs.find((dir) => hasXcodeProjectFile(dir, 'project.pbxproj'))
      : null) ??
    null
  );
}

function hasXcodeProjectFile(dir: string, fileName: string): boolean {
  let entries: string[];
  try {
    entries = fs.readdirSync(dir);
  } catch {
    return false;
  }

  return entries.some(
    (entry) =>
      entry.endsWith('.xcodeproj') &&
      fs.existsSync(path.join(dir, entry, fileName)),
  );
}
