import { levelInfo, levelColor, MAX_LEVEL } from '../lib/levels'

interface LevelBadgeProps {
  xp?: number | null
  size?: number
  /** Mostra "Nível N" ao lado do círculo, para telas com mais espaço. */
  withLabel?: boolean
  className?: string
}

type Insignia = 'star' | 'diamond' | 'crown' | null

/**
 * Insígnia que aparece acima do círculo a partir de certos níveis.
 *
 * São três patamares, e a insígnia acompanha a pessoa por toda a faixa:
 * estrela do 100 ao 499, diamante do 500 ao 999, coroa no 1000.
 */
function insigniaFor(level: number): Insignia {
  if (level >= MAX_LEVEL) return 'crown'
  if (level >= 500) return 'diamond'
  if (level >= 100) return 'star'
  return null
}

const INSIGNIA_LABEL: Record<Exclude<Insignia, null>, string> = {
  star: 'estrela',
  diamond: 'diamante',
  crown: 'coroa'
}

/**
 * Pontos de uma estrela de cinco pontas.
 *
 * Calculada em vez de escrita à mão para sair simétrica em qualquer tamanho —
 * um path fixo copiado da internet costuma ter pontas desiguais que aparecem
 * quando a figura é ampliada.
 */
function starPoints(cx: number, cy: number, outer: number, inner: number): string {
  const points: string[] = []

  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner
    // Começa apontando para cima; cada passo avança 36 graus.
    const angle = (Math.PI / 5) * i - Math.PI / 2
    points.push(`${cx + radius * Math.cos(angle)},${cy + radius * Math.sin(angle)}`)
  }

  return points.join(' ')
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
  const insignia = insigniaFor(info.level)

  // A insígnia fica acima do círculo, então o SVG cresce em altura. A largura
  // não muda: manter `width` igual ao lado do viewBox evita que o desenho seja
  // esticado quando a altura aumenta.
  const crest = insignia ? size * 0.6 : 0
  const height = size + crest

  // A espessura acompanha o tamanho para o anel não sumir nos badges pequenos
  // nem virar um donut nos grandes.
  const stroke = Math.max(2, size * 0.1)
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const cy = crest + size / 2

  // O número precisa caber dentro do anel, e "1000" ocupa o dobro de "9".
  // Em vez de escolher tamanhos na mão, deriva-se a fonte do espaço livre:
  // largura aproximada de um dígito é 0,62 do tamanho da fonte.
  const digits = String(info.level).length
  const innerWidth = size - stroke * 2 - size * 0.1
  const fontSize = Math.min(size * 0.5, innerWidth / (digits * 0.62))

  // Caixa da insígnia: centralizada, com uma folga antes do anel — sem ela a
  // figura encosta no círculo e os dois viram uma mancha só.
  const crestGap = size * 0.12
  const crestWidth = size * 0.66
  const crestHeight = crest - crestGap
  const crestX = (size - crestWidth) / 2

  const base =
    info.level >= MAX_LEVEL
      ? `Nível máximo (${MAX_LEVEL}) — ${info.xp.toLocaleString('pt-BR')} pontos`
      : `Nível ${info.level} — ${info.xpIntoLevel.toLocaleString('pt-BR')} de ${info.xpForNextLevel.toLocaleString('pt-BR')} para o próximo`

  const title = insignia ? `${base} · ${INSIGNIA_LABEL[insignia]}` : base

  return (
    <span
      className={`inline-flex items-center gap-1.5 align-middle ${className}`}
      title={title}
      aria-label={title}
    >
      {/* A margem negativa faz o layout enxergar só o círculo, de modo que ele
          alinhe com o texto ao lado; a insígnia é desenhada por cima, avançando
          na entrelinha. Sem isto, o SVG inteiro é centralizado e o círculo
          desce em relação ao nome. */}
      <svg
        width={size}
        height={height}
        viewBox={`0 0 ${size} ${height}`}
        className="shrink-0"
        style={{ marginTop: -crest }}
      >
        {insignia && (
          // SVG aninhado com viewBox próprio: as três figuras são desenhadas
          // num quadrado 24x24 e o navegador encaixa cada uma na caixa acima do
          // anel. `xMidYMax` cola a base da figura no limite de baixo, então
          // todas ficam à mesma distância do círculo, apesar de terem alturas
          // diferentes.
          <svg
            x={crestX}
            y={0}
            width={crestWidth}
            height={crestHeight}
            viewBox="0 0 24 24"
            preserveAspectRatio="xMidYMax meet"
            fill={color}
          >
            {insignia === 'star' && <polygon points={starPoints(12, 12.8, 11.2, 4.7)} />}

            {insignia === 'diamond' && (
              // Gema lapidada: mesa reta no topo, ombros largos e ponta
              // embaixo. É mais larga do que alta de propósito — quase quadrada
              // ela lê como uma gota, não como um diamante. Facetas internas
              // ficariam borradas nos tamanhos pequenos, então é sólida.
              <polygon points="5,4 19,4 23.4,10.5 12,21 0.6,10.5" />
            )}

            {insignia === 'crown' && (
              // Três pontas com vales entre elas e uma base reta.
              <path d="M1 4.5 L8 13 L12 2 L16 13 L23 4.5 L21.2 22 L2.8 22 Z" />
            )}
          </svg>
        )}

        {/* Trilho: mostra o quanto ainda falta. */}
        <circle
          cx={size / 2}
          cy={cy}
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
          cy={cy}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - info.progress)}
          transform={`rotate(-90 ${size / 2} ${cy})`}
          className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
        />

        <text
          x={size / 2}
          y={cy}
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
