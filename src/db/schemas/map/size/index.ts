import { t } from '@lingui/core/macro';

export const sizeOptions = [
  { label: getSizeLabel('S'), value: 'S' },
  { label: getSizeLabel('M'), value: 'M' },
  { label: getSizeLabel('L'), value: 'L' },
];

function getSizeLabel(size: 'S' | 'M' | 'L') {
  switch (size) {
    case 'S':
      return t`Small (24x24)`;
    case 'M':
      return t`Medium (64x64)`;
    case 'L':
      return t`Large (128x128)`;
  }
}
