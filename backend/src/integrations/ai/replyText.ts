const referenceMarkers = /(?:\\?\[\s*)+R\d+(?:(?:\s*\\?\])*(?:\s*[,;–—-]\s*|\s+)(?:\\?\[\s*)*R\d+)*(?:\s*\\?\])+/gi;
const bracketEntities = /&(?:#0*9[13]|#x0*5[bd]|[lr]brack);|[［］]/gi;
const markdownResource = /(!?)\[([^\[\]\n]*(?:\[[^\[\]\n]*\][^\[\]\n]*)*)\](?:\((?:[^()\n]|\([^()\n]*\))*\)|\[[^\]\n]*\])/g;
const referenceHeading = /^(?:sumber(?: rujukan)?|(?:daftar )?referensi(?: pengetahuan)?|daftar (?:sumber|rujukan|pustaka)|references?|sources?|(?:raw |internal )?retrieval context|konteks (?:rag|internal)|(?:metadata|diagnostik) rag|rag (?:metadata|diagnostics)|(?:system|developer) prompt)\s*(?::.*)?$/i;
const retrievalField = /^(?:\{[ \t]*)?"?(?:knowledge[_ -]?base[_ -]?id|chunk[_ -]?(?:ids?|text)|document[_ -]?id|correlation[_ -]?id|retrieval(?:[_ -]?scope)?|cited[_ -]?reference[_ -]?ids|local[_ -]?retrieval)"?\s*[:=]/i;
const fencedBlock = /^[ \t]*(\x60{3,}|~{3,})[^\r\n]*\r?\n[\s\S]*?(?:^[ \t]*\1[ \t]*\r?$|(?![\s\S]))/gm;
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
    .map(line => line.replace(/\([ \t]*\)/g, '').replace(/(\*{1,3}|_{1,3}|\x60)[ \t,.;:!?]+\1/g, ''))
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
  const withoutResources = text
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .replace(/<(script|style|iframe|template|retrieval[_-]context|knowledge[_-]context|system[_-]prompt)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '')
    .replace(/<\/?[a-z][\w:-]*(?=[\s/>])[^<>]*>/gi, '')
    .replace(fencedBlock, block => block.split('\n').some(line => retrievalField.test(line.trim())) ? '' : block)
    .replace(bracketEntities, bracket => /91|5b|lbrack|［/i.test(bracket) ? '[' : ']')
    .replace(/^[ \t]*\[[^\]\n]+\]:[ \t]*<?(?:https?:\/\/|\/)[^\n]*$/gim, '')
    .replace(markdownResource, (_match, image: string, label: string) => image ? '' : cleanReply('[' + label + ']') ? label : '')
    .replace(/<?https?:\/\/[^\s<>()\[\]]*[^\s<>()\[\].,;:!?]>?/gi, '')
    .replace(/^([ \t]*)[•●▪◦‣∙][ \t]*/gm, '$1- ')
    .replace(/^([ \t]*)[–—][ \t]+/gm, '$1- ');

  const lines = withoutResources.replace(/\r\n?/g, '\n').split('\n');
  const visible: string[] = [];
  for (const line of lines) {
    const label = line.trim().replace(/^(?:#{1,6}|[-+*>]|\d+[.)])[ \t]+/, '')
      .replace(/[*\x60]|^_{1,3}|_{1,3}(?=[:\s]*$)/g, '');
    if (referenceHeading.test(label)) break;
    if (!retrievalField.test(label)) visible.push(line);
  }
  return cleanReply(visible.join('\n')) || emptyReply;
}
