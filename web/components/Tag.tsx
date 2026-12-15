import type { Tag as TagT } from '../../src/shared/types';
export function Tag({ tag }: { tag: TagT }) {
  return <span class="tag" style={{ background: tag.bg, color: tag.fg }}>{tag.name}</span>;
}
