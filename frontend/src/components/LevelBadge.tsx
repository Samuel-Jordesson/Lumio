import { levelInfo, levelColor, MAX_LEVEL } from '../lib/levels'

interface LevelBadgeProps {
  xp?: number | null
  size?: number
  /** Mostra "Nível N" ao lado do círculo, para telas com mais espaço. */
  withLabel?: boolean
  className?: string
}

/**
 * Distintivo de nível: um círculo com o número dentro e um anel que se preenche
 * conforme a pessoa avança para o próximo nível.
 *
 * Desenhado em SVG e não com bordas CSS porque o anel precisa ser parcial — um
 * arco que cresce de 0% a 100%. Com `stroke-dasharray` isso é uma conta só.
 */
const LevelBadge: React.FC<LevelBadgeProps> = ({
  xp,
  size = 28,
  withLabel = false,
  className = ''
}) => {
  const info = levelInfo(xp)
  const color = levelColor(info.level)

  // A espessura acompanha o tamanho para o anel não sumir nos badges pequenos
  // nem virar um donut nos grandes.
  const stroke = Math.max(2, size * 0.1)
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius

  // O número precisa caber dentro do anel, e "1000" ocupa o dobro de "9".
  // Em vez de escolher tamanhos na mão, deriva-se a fonte do espaço livre:
  // largura aproximada de um dígito é 0,62 do tamanho da fonte.
  const digits = String(info.level).length
  const innerWidth = size - stroke * 2 - size * 0.1
  const fontSize = Math.min(size * 0.5, innerWidth / (digits * 0.62))

  const title =
    info.level >= MAX_LEVEL
      ? `Nível máximo (${MAX_LEVEL}) — ${info.xp.toLocaleString('pt-BR')} pontos`
      : `Nível ${info.level} — ${info.xpIntoLevel.toLocaleString('pt-BR')} de ${info.xpForNextLevel.toLocaleString('pt-BR')} para o próximo`

  return (
    <span
      className={`inline-flex items-center gap-1.5 align-middle ${className}`}
      title={title}
      aria-label={title}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
        {/* Trilho: mostra o quanto ainda falta. */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeOpacity={0.2}
          strokeWidth={stroke}
        />

        {/* Arco de progresso. Girado -90 graus para começar no topo, que é onde
            o olho espera que uma barra circular comece. */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - info.progress)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
        />

        <text
          x="50%"
          y="50%"
          dominantBaseline="central"
          textAnchor="middle"
          fill={color}
          fontSize={fontSize}
          fontWeight="700"
        >
          {info.level}
        </text>
      </svg>

      {withLabel && (
        <span className="text-body-sm text-gray-500 dark:text-gray-400">
          Nível {info.level}
        </span>
      )}
    </span>
  )
}

export default LevelBadge
