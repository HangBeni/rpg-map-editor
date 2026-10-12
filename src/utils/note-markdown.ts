import { renderMarkdownReact } from '@tanstack/markdown/react';
import { cloneElement, isValidElement, type ReactNode } from 'react';

const blockBoundaries = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'li',
  'blockquote',
  'pre',
  'figure',
  'table',
  'tr',
  'section',
]);

type ReadingProps = {
  children?: ReactNode;
  id?: string;
  href?: string;
  className?: string;
  'aria-describedby'?: string;
};

function readingText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(readingText).join('');
  if (isValidElement<ReadingProps>(node))
    return readingText(node.props.children);
  return '';
}

/** Explicit text boundaries keep DOM Range offsets identical on client and server. */
function readingNode(node: ReactNode, idPrefix: string): ReactNode {
  if (Array.isArray(node))
    return node.map((child, index) => {
      const rendered = readingNode(child, idPrefix);
      return isValidElement(rendered) && rendered.key === null
        ? cloneElement(rendered, { key: index })
        : rendered;
    });
  if (!isValidElement<ReadingProps>(node)) return node;
  const { id, href } = node.props;
  const props: ReadingProps = {};
  if (id) props.id = `${idPrefix}${id}`;
  if (href?.startsWith('#user-content-fn'))
    props.href = `#${idPrefix}${href.slice(1)}`;
  if (node.props['aria-describedby'] === 'footnote-label')
    props['aria-describedby'] = `${idPrefix}footnote-label`;
  // The generated footnote heading is part of selectable text, so keep it visible.
  if (id === 'footnote-label') props.className = undefined;
  if (node.type === 'br' || node.type === 'hr')
    return [cloneElement(node, props), '\n'];

  const children = readingNode(node.props.children, idPrefix);
  if (typeof node.type !== 'string') return cloneElement(node, props, children);
  if (node.type === 'input') return cloneElement(node, props);
  const text = readingText(children);
  const separator =
    node.type === 'td' || node.type === 'th'
      ? '\t'
      : blockBoundaries.has(node.type) && !text.endsWith('\n')
        ? '\n'
        : '';
  return cloneElement(node, props, children, separator);
}

export function renderNoteMarkdown(
  source: string,
  idPrefix = 'note-'
): ReactNode {
  return readingNode(
    renderMarkdownReact(source, {
      allowHtml: false,
      frontmatter: false,
      headingIds: false,
      urlTransform: (_url, kind, defaultUrl) =>
        kind === 'image' ? null : defaultUrl,
    }),
    idPrefix
  );
}

export function getNoteReadingText(source: string): string {
  return readingText(renderNoteMarkdown(source));
}
