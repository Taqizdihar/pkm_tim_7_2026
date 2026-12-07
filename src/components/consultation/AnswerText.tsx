import { Fragment, memo, type ReactNode } from 'react';
import { Lexer, type MarkedToken, type Token } from 'marked';
import { memberReply } from '../../../backend/src/integrations/ai/replyText.ts';

function renderTokens(tokens: Token[]): ReactNode {
  return tokens.map((token, index) => <Fragment key={index}>{renderToken(token as MarkedToken)}</Fragment>);
}

function renderToken(token: MarkedToken): ReactNode {
  switch (token.type) {
    case 'heading': return <h3>{renderTokens(token.tokens)}</h3>;
    case 'paragraph': return <p>{renderTokens(token.tokens)}</p>;
    case 'strong': return <strong>{renderTokens(token.tokens)}</strong>;
    case 'em': return <em>{renderTokens(token.tokens)}</em>;
    case 'blockquote': return <blockquote>{renderTokens(token.tokens)}</blockquote>;
    case 'codespan': return <code>{token.text}</code>;
    case 'code': return <pre><code>{token.text}</code></pre>;
    case 'hr': return <hr />;
    case 'br': return <br />;
    case 'escape': return token.text;
    case 'text': return token.tokens ? renderTokens(token.tokens) : token.text;
    case 'link': return token.autolink ? null : renderTokens(token.tokens);
    case 'list': {
      const items = token.items.map((item, index) => <li key={index}>{renderTokens(item.tokens)}</li>);
      return token.ordered ? <ol start={Number(token.start)}>{items}</ol> : <ul>{items}</ul>;
    }
    default: return null;
  }
}

// The lexer supplies structure. The component chooses every element and never renders model HTML.
export const AnswerText = memo(function AnswerText({ text }: { text: string }) {
  return <div className="consultation-answer">{renderTokens(Lexer.lex(memberReply(text), { gfm: false }))}</div>;
});
