// Detecção de links em texto livre.
//
// A expressão cobre os dois jeitos que as pessoas escrevem: com o esquema
// ("https://site.com") e sem ele ("site.com.br", "www.site.com"). O segundo caso
// exige um domínio com ponto e uma terminação de pelo menos duas letras, senão
// qualquer "3.5" ou "arquivo.zip" no meio da frase viraria link.
const URL_PATTERN =
  /\b(?:https?:\/\/[^\s<>"']+|(?:www\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s<>"']*)?)/gi

// Pontuação que costuma encostar no fim de um link dentro de uma frase e não
// faz parte dele: "olha isso: site.com." ou "(veja site.com)".
const TRAILING = /[.,;:!?)\]}'"]+$/

// Terminações que quase sempre são nome de arquivo, não domínio. Sem esta
// lista, "baixe o arquivo.zip" viraria link — e `.zip` chegou mesmo a ser
// registrado como domínio de topo, então a regex sozinha não distingue.
const FILE_ENDINGS = new Set([
  'zip', 'rar', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'mp3', 'mp4', 'mov', 'avi', 'mkv',
  'exe', 'apk', 'dmg', 'iso', 'json', 'xml', 'js', 'ts', 'css', 'html', 'py'
])

/**
 * Decide se um endereço sem esquema é mesmo um site.
 *
 * Só entra em jogo quando a pessoa escreveu "site.com" em vez de
 * "https://site.com". Com `www.` na frente ou uma barra depois, a intenção é
 * clara; sem nenhum dos dois, uma terminação de arquivo indica que era só um
 * nome de arquivo no meio da frase.
 */
function looksLikeDomain(value: string): boolean {
  if (/^www\./i.test(value) || value.includes('/')) return true

  const tld = value.split('.').pop()?.toLowerCase() ?? ''
  return !FILE_ENDINGS.has(tld)
}

// Assunto marcado com #. As mesmas regras do servidor (backend/src/lib/
// hashtags.js): começa com letra ou número, aceita acento, _ e -, e não casa o
// "#" do meio de uma palavra nem "##".
const HASHTAG_PATTERN = /(?<![\w#])#([\p{L}\p{N}][\p{L}\p{N}_-]{0,49})/gu

export interface TextPart {
  type: 'text' | 'link' | 'hashtag'
  value: string
  /** Endereço completo, já com esquema — só existe quando `type` é 'link'. */
  href?: string
  /** Tag normalizada, sem o # — só existe quando `type` é 'hashtag'. */
  tag?: string
}

/**
 * Transforma um endereço escrito pela pessoa num href seguro.
 *
 * Devolve null para qualquer coisa que não seja http ou https. Isso é o que
 * barra `javascript:alert(1)` e `data:text/html,...`, que executariam script na
 * origem do Lumio se fossem parar num href.
 */
export function safeHref(raw: string): string | null {
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`

  try {
    const url = new URL(candidate)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.href
  } catch {
    return null
  }
}

/**
 * Quebra o texto em trechos comuns, links e hashtags, na ordem original.
 *
 * Os links são localizados primeiro e as hashtags só nos pedaços de texto que
 * sobraram — assim um "#" dentro de uma URL (a âncora da página) não vira tag.
 */
export function splitLinks(text: string): TextPart[] {
  if (!text) return []

  const parts: TextPart[] = []
  let cursor = 0

  // `matchAll` num regex global percorre todas as ocorrências sem o vaivém de
  // `lastIndex` que o `exec` em laço exige.
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0
    let found = match[0]

    // A pontuação final volta para o texto comum, não para o link.
    const trailing = found.match(TRAILING)?.[0] ?? ''
    if (trailing) found = found.slice(0, -trailing.length)

    const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(found)
    if (!hasScheme && !looksLikeDomain(found)) continue

    const href = safeHref(found)
    if (!href) continue

    if (start > cursor) {
      parts.push(...splitHashtags(text.slice(cursor, start)))
    }

    parts.push({ type: 'link', value: found, href })
    cursor = start + found.length
  }

  if (cursor < text.length) {
    parts.push(...splitHashtags(text.slice(cursor)))
  }

  return parts
}

/** Separa hashtags de um trecho que já se sabe não conter links. */
function splitHashtags(text: string): TextPart[] {
  const parts: TextPart[] = []
  let cursor = 0

  for (const match of text.matchAll(HASHTAG_PATTERN)) {
    const start = match.index ?? 0
    const raw = match[1]

    // Só numérico não é assunto: "#2024" viraria tag sem significar nada.
    if (!/\p{L}/u.test(raw)) continue

    if (start > cursor) {
      parts.push({ type: 'text', value: text.slice(cursor, start) })
    }

    parts.push({ type: 'hashtag', value: `#${raw}`, tag: raw.toLowerCase() })
    cursor = start + raw.length + 1
  }

  if (cursor < text.length) {
    parts.push({ type: 'text', value: text.slice(cursor) })
  }

  return parts
}

/** Quantos links há no texto — usado para avisar quem está escrevendo. */
export function countLinks(text: string): number {
  return splitLinks(text).filter((part) => part.type === 'link').length
}

/** Hashtags encontradas no texto, normalizadas e sem repetição. */
export function extractTags(text: string): string[] {
  const tags = splitLinks(text)
    .filter((part) => part.type === 'hashtag')
    .map((part) => part.tag as string)

  return [...new Set(tags)]
}
