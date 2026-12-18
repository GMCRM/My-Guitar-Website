/**
 * Post text from the admin editor is plain text: blank lines start a new
 * paragraph, single line breaks are kept. Older posts saved as HTML are shown
 * as they were.
 */
export default function PostBody({ content }: { content: string }) {
  const looksLikeHtml = /<(p|br|div|h[1-6]|ul|ol|li|strong|em|a|blockquote|img)\b/i.test(content);
  const className =
    'space-y-6 text-lg leading-[1.8] text-[#3a2a1e] sm:text-xl [&_a]:text-[#8a4a12] [&_a]:underline [&_h2]:font-serif [&_h2]:text-3xl [&_h2]:font-semibold [&_h3]:text-2xl [&_h3]:font-semibold [&_img]:rounded-xl [&_li]:ml-6 [&_ol]:list-decimal [&_ul]:list-disc [&_blockquote]:border-l-4 [&_blockquote]:border-[#d9a066] [&_blockquote]:pl-5 [&_blockquote]:italic';

  if (looksLikeHtml) {
    return <div className={className} dangerouslySetInnerHTML={{ __html: content }} />;
  }

  const paragraphs = content
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className={className}>
      {paragraphs.map((paragraph, i) => (
        <p key={i} className="whitespace-pre-line">
          {paragraph}
        </p>
      ))}
    </div>
  );
}
