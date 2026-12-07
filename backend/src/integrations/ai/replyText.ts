const referenceMarkers = /(?:\\?\[\s*)+R\d+(?:(?:\s*\\?\])*(?:\s*[,;–—-]\s*|\s+)(?:\\?\[\s*)*R\d+)*(?:\s*\\?\])+/gi;
const emptyMarkup = /^[ \t]*(?:(?:[-*+]|\d+[.)]|#{1,6})(?:[ \t]+|$))?[,.;:!? \t]*$/;
const protectedMarkup = /(!?\[[^\]\n]+\](?:\([^\s)]+\))?|https?:\/\/[^\s<>]*[^\s<>.,;!?)]|`[^`\n]+`)/g;
export const emptyReply = 'Jawaban belum tersedia. Coba tulis kembali pertanyaan Anda dengan jenis budidaya dan kondisi yang terlihat.';

export function cleanReply(text: string, onReference?: (id: string) => void) {
  const withoutReferences = text.replace(/[ \t]+(?=\r?$)/gm, '').replace(referenceMarkers, marker => {
    if (onReference) {
      for (const id of marker.match(/R\d+/gi) ?? []) onReference(id.toUpperCase());
    }
    return ' ';
  });
  return withoutReferences.replace(/\r\n?/g, '\n').split('\n')
    .map(line => line.replace(/\([ \t]*\)|\*\*[ \t]+\*\*|\x60[ \t]+\x60/g, ''))
    .filter(line => line === '' || !emptyMarkup.test(line))
    .map(line => line.split(protectedMarkup).map((part, index) => index % 2 ? part : part
      .replace(/[ \t]*(?:[,;:][ \t]*)+(?=[.!?])/g, '')
      .replace(/[.!?](?:[ \t]*[.!?])+/g, (marks, offset: number) => {
        if (marks === '...' || marks === '..' && /\d/.test(part[offset - 1] ?? '') &&
            /\d/.test(part[offset + marks.length] ?? '')) return marks;
        return marks.match(/[!?]/)?.[0] ?? '.';
      })
      .replace(/[ \t]+(?=[,;:!?]|\.(?!\.))/g, '')
      .replace(/([.!?])[,;]+/g, '$1')
      .replace(/([,;])\1+/g, '$1')
      .replace(/[!?](?=\p{L})|(?<!\.)\.(?=\p{Lu}\p{Ll})/gu, '$& ')
      .replace(/(?<=\S)[ \t]{2,}(?=\S)/g, ' ')).join('').trimEnd())
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function memberReply(text: string) {
  return cleanReply(text) || emptyReply;
}
