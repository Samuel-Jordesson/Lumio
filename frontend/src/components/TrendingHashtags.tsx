import { useQuery } from 'react-query'
import { TrendingUp } from 'lucide-react'
import { api } from '../services/api'

interface Trending {
  tag: string
  posts: number
  searches: number
}

interface TrendingHashtagsProps {
  /** Chamado ao clicar num assunto, para a busca acontecer sem recarregar. */
  onSelect: (tag: string) => void
  className?: string
}

/**
 * Assuntos em alta, no estilo do painel lateral do X.
 *
 * O ranking vem do servidor e considera as publicações dos últimos sete dias,
 * com as buscas como sinal secundário — o cálculo fica em backend/src/lib/
 * hashtags.js.
 */
const TrendingHashtags: React.FC<TrendingHashtagsProps> = ({ onSelect, className = '' }) => {
  const { data: trending = [], isLoading } = useQuery<Trending[]>(
    'trending-hashtags',
    async () => (await api.get('/posts/hashtags/trending')).data,
    {
      // O ranking muda devagar; recarregar a cada poucos minutos basta e evita
      // uma consulta agregada a cada visita ao explorar.
      staleTime: 5 * 60 * 1000
    }
  )

  if (isLoading) return null

  return (
    <aside className={className}>
      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden">
        <h2 className="flex items-center gap-2 px-4 py-3 text-heading-xs text-gray-900 dark:text-gray-100 border-b border-gray-200 dark:border-gray-800">
          <TrendingUp className="w-4 h-4 shrink-0 text-gray-500 dark:text-gray-400" />
          Em alta
        </h2>

        {trending.length === 0 ? (
          <p className="px-4 py-4 text-body-sm text-gray-500 dark:text-gray-400">
            Nenhum assunto em alta ainda. Use <span className="font-medium">#</span> nas suas
            publicações para começar um.
          </p>
        ) : (
          <ul>
            {trending.map((item, index) => (
              <li key={item.tag}>
                <button
                  onClick={() => onSelect(item.tag)}
                  className="w-full px-4 py-2.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <p className="text-caption">{index + 1} · Assunto em alta</p>
                  <p className="text-body-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                    #{item.tag}
                  </p>
                  <p className="text-caption">
                    {item.posts} {item.posts === 1 ? 'publicação' : 'publicações'}
                    {item.searches > 0 &&
                      ` · ${item.searches} ${item.searches === 1 ? 'busca' : 'buscas'}`}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  )
}

export default TrendingHashtags
