import { mkdir, readFile, writeFile } from 'node:fs/promises';

import { compilePhosphorIcon } from '@opsydyn/foldkit-phosphor/compile';

const names = [
  'user',
  'package',
  'cloud',
  'stack',
  'cube',
  'plus',
  'arrow-counter-clockwise',
  'trash',
  'download-simple',
  'arrow-clockwise',
  'note-blank',
  'flag',
  'dots-three',
  'chat-centered-dots',
  'toolbox',
  'sidebar-simple',
  'magnifying-glass',
  'corners-out',
  'corners-in',
  'minus',
  'bounding-box',
  'selection',
  'arrow-u-up-left',
  'map-trifold',
  'path',
  'question',
  'clock-counter-clockwise',
  'users-three',
  'gear-six',
  'arrow-left',
  'arrow-right',
  'keyboard',
  'graph',
  'arrows-out',
  'upload-simple',
  'diamonds-four',
  'database',
  'lightning',
  'hexagon',
  'identification-card',
  'link',
  'books',
  'caret-right',
  'x',
  'clipboard',
  'brackets-curly',
  'file-svg',
  'tree-structure',
  'align-left',
  'align-top',
  'arrows-out-line-horizontal',
  'arrows-out-line-vertical',
  'check',
] as const;
const definitions = await Promise.all(
  names.map(async (name) => {
    const source = await readFile(
      new URL(import.meta.resolve(`@phosphor-icons/core/assets/duotone/${name}-duotone.svg`)),
      'utf8',
    );
    return [name, compilePhosphorIcon(source)] as const;
  }),
);
// Original ZLOZ hat and sparkles use the same passive geometry as the pinned icons.
const alchemy = compilePhosphorIcon(`<svg viewBox="0 0 256 256" fill="currentColor">
  <path fill-rule="evenodd" d="M38 174Q92 16 149 20L211 43 153 62Q154 106 208 174Q129 200 38 174ZM112 82L102 109 76 119 102 129 112 156 122 129 148 119 122 109Z"/>
  <path d="M12 181Q124 222 244 181Q256 232 128 232T12 181Z"/>
  <path d="M211 71L219 96 244 104 219 112 211 137 203 112 178 104 203 96Z"/>
</svg>`);
await writeFile(
  new URL('../src/appearance/icon-data.ts', import.meta.url),
  `// Generated with original ZLOZ Alchemy artwork and @phosphor-icons/core 2.1.1; see public/third-party/PHOSPHOR-LICENSE.\nimport type { PhosphorIconDefinition } from '@opsydyn/foldkit-phosphor';\nexport const icons = ${JSON.stringify({ ...Object.fromEntries(definitions), alchemy })} as const satisfies Readonly<Record<string, PhosphorIconDefinition>>;\n`,
);
const notices = new URL('../public/third-party/', import.meta.url);
await mkdir(notices, { recursive: true });
const license = await readFile(
  new URL('../LICENSE', import.meta.resolve('@phosphor-icons/core')),
  'utf8',
);
await writeFile(new URL('PHOSPHOR-LICENSE', notices), license.replaceAll('\r\n', '\n'));
