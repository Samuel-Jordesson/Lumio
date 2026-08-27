import { Link } from 'react-router-dom'
import { splitLinks } from '../lib/links'

interface RichTextProps {
  children: string
  className?: string
  /**
   * Aparência dos links. Existe porque dentro de um balão colorido a cor
   * primária some no fundo — ali o link precisa herdar a cor do texto e se
   * distinguir pelo sublinhado.
   */
  linkClassName?: string
}

/**
 * Texto de publicação ou mensagem com os links já clicáveis.
 *
 * Monta elementos React em vez de `dangerouslySetInnerHTML`: assim o conteúdo
 * escrito pelas pessoas nunca é interpretado como HTML, e um post com
 * `<script>` continua sendo só texto na tela.
 */
const RichText: React.FC<RichTextProps> = ({
  children,
  className = '',
  linkClassName = 'text-primary-600 dark:text-primary-400 hover:underline'
}) => {
  const parts = splitLinks(children)

  return (
    <span className={className}>
      {parts.map((part, index) =>
        part.type === 'link' ? (
          <a
            key={index}
            href={part.href}
            target="_blank"
            // `noopener` impede que a página aberta mexa nesta pela
            // `window.opener`; `noreferrer` não vaza o endereço de origem.
            rel="noopener noreferrer nofollow"
            // O clique não deve disparar o que estiver em volta (abrir o post,
            // por exemplo) — só seguir o link.
            onClick={(event) => event.stopPropagation()}
            className={`${linkClassName} break-all`}
          >
            {part.value}
          </a>
        ) : part.type === 'hashtag' ? (
          // Leva para o explorar já buscando o assunto.
          <Link
            key={index}
            to={`/explore?tab=posts&q=%23${encodeURIComponent(part.tag ?? '')}`}
            onClick={(event) => event.stopPropagation()}
            className={linkClassName}
          >
            {part.value}
          </Link>
        ) : (
          <span key={index}>{part.value}</span>
        )
      )}
    </span>
  )
}

export default RichText
