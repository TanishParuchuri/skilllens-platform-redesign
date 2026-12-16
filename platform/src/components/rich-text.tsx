import katex from 'katex'
import 'katex/contrib/mhchem'
import { Fragment, type ReactNode } from 'react'

/**
 * Renders question text: paragraphs, **bold**, *italic*, `code`, simple lists, and LaTeX in $…$ / $$…$$
 * (with \ce{} chemistry). Text is never injected as HTML; only KaTeX's own output is, with `trust: false`.
 */
function renderMath(tex: string, display: boolean) {
  const html = katex.renderToString(tex, { displayMode: display, throwOnError: false, trust: false, strict: 'ignore', output: 'htmlAndMathml' })
  return <span dangerouslySetInnerHTML={{ __html: html }} />
}

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  // Split out math first, then simple emphasis in the plain parts.
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\*\*([^*]+)\*\*|\*([^*\n]+)\*|`([^`]+)`/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const k = `${keyBase}-${i++}`
    if (m[1] !== undefined) out.push(<Fragment key={k}>{renderMath(m[1], true)}</Fragment>)
    else if (m[2] !== undefined) out.push(<Fragment key={k}>{renderMath(m[2], false)}</Fragment>)
    else if (m[3] !== undefined) out.push(<strong key={k}>{m[3]}</strong>)
    else if (m[4] !== undefined) out.push(<em key={k}>{m[4]}</em>)
    else if (m[5] !== undefined) out.push(<code key={k}>{m[5]}</code>)
    last = re.lastIndex
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function RichText({ text, className = '' }: { text: string | null | undefined; className?: string }) {
  if (!text) return null
  const blocks = text.replace(/\r\n/g, '\n').split(/\n{2,}/)
  return (
    <div className={`prose-q ${className}`}>
      {blocks.map((block, bi) => {
        const lines = block.split('\n')
        if (lines.every(l => /^\s*[-*]\s+/.test(l))) {
          return <ul key={bi}>{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*[-*]\s+/, ''), `${bi}-${li}`)}</li>)}</ul>
        }
        if (lines.every(l => /^\s*\d+[.)]\s+/.test(l))) {
          return <ol key={bi}>{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*\d+[.)]\s+/, ''), `${bi}-${li}`)}</li>)}</ol>
        }
        return <p key={bi}>{lines.map((l, li) => <Fragment key={li}>{li > 0 && <br />}{inline(l, `${bi}-${li}`)}</Fragment>)}</p>
      })}
    </div>
  )
}
