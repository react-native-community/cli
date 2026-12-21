/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import path from 'path';
import {
  writeFiles,
  getTempDirectory,
  cleanup,
} from '../../../../../jest/helpers';
import {getDependencyConfig} from '../index';

const dependencyConfig = getDependencyConfig({platformName: 'ios'});

describe('ios::getDependencyConfig', () => {
  let DIR = '';

  afterEach(() => {
    if (DIR) {
      cleanup(DIR);
    }
  });

  it('returns null when there is no podspec', () => {
    DIR = getTempDirectory('apple_dep_config_no_podspec');
    writeFiles(DIR, {
      'package.json': JSON.stringify({name: 'spm-only', version: '1.0.0'}),
      'Package.swift': '// swift-tools-version: 5.9',
    });

    expect(dependencyConfig(DIR, {})).toBeNull();
  });

  it('returns a config without podspecPath when swiftPackage is true and there is no podspec', () => {
    DIR = getTempDirectory('apple_dep_config_swiftpm');
    writeFiles(DIR, {
      'package.json': JSON.stringify({name: 'spm-only', version: '1.0.0'}),
      'Package.swift': '// swift-tools-version: 5.9',
    });

    expect(dependencyConfig(DIR, {swiftPackage: true})).toEqual({
      version: '1.0.0',
      configurations: [],
      scriptPhases: [],
      swiftPackage: true,
    });
  });

  it('keeps the podspec path when a podspec exists', () => {
    DIR = getTempDirectory('apple_dep_config_podspec');
    writeFiles(DIR, {
      'package.json': JSON.stringify({name: 'pods-lib', version: '2.0.0'}),
      'Test.podspec': '',
    });

    expect(dependencyConfig(DIR, {})).toEqual({
      podspecPath: path.join(DIR, 'Test.podspec'),
      version: '2.0.0',
      configurations: [],
      scriptPhases: [],
    });
  });

  it('keeps podspecPath when swiftPackage is true and a podspec exists', () => {
    DIR = getTempDirectory('apple_dep_config_both');
    writeFiles(DIR, {
      'package.json': JSON.stringify({name: 'both-lib', version: '3.0.0'}),
      'Both.podspec': '',
    });

    expect(dependencyConfig(DIR, {swiftPackage: true})).toEqual({
      podspecPath: path.join(DIR, 'Both.podspec'),
      version: '3.0.0',
      configurations: [],
      scriptPhases: [],
      swiftPackage: true,
    });
  });
});
