"use client";

import { useState } from "react";
import { data, dinheiro } from "@/lib/format";
import type { DiaFluxo } from "@/lib/types";

// Entradas × saídas por dia: barras lado a lado, um eixo só (R$).
// Cores: slots 1 e 2 da paleta categórica validada (azul / laranja);
// o laranja fica abaixo de 3:1 no branco, por isso a tabela logo abaixo
// e a legenda com texto acompanham o gráfico.
const COR_ENTRADA = "#257de0";
const COR_SAIDA = "#f47230";

export function GraficoFluxo({ dias }: { dias: DiaFluxo[] }) {
  const [foco, setFoco] = useState<number | null>(null);
  const maior = Math.max(1, ...dias.flatMap((d) => [Number(d.entradas), Number(d.saidas)]));

  const W = 720, H = 180, PAD_B = 22, PAD_T = 8;
  const larguraDia = W / dias.length;
  const barra = Math.max(2, Math.min(10, larguraDia / 2 - 3));
  const y = (v: number) => H - PAD_B - (v / maior) * (H - PAD_B - PAD_T);

  const d = foco !== null ? dias[foco] : null;

  return (
    <figure className="cartao mb-6">
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-semibold">Entradas e saídas por dia</span>
        <span className="flex gap-4 text-stone-600">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COR_ENTRADA }} />Entradas</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COR_SAIDA }} />Saídas</span>
        </span>
      </figcaption>

      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img"
          aria-label="Gráfico de barras com entradas e saídas de cada dia do mês; os valores estão na tabela abaixo.">
          <line x1="0" x2={W} y1={H - PAD_B} y2={H - PAD_B} stroke="#d6d3d1" />
          {dias.map((dia, i) => {
            const cx = i * larguraDia + larguraDia / 2;
            const e = Number(dia.entradas), s = Number(dia.saidas);
            return (
              <g key={dia.dia} onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)}>
                {/* área de toque maior que a barra */}
                <rect x={i * larguraDia} y={0} width={larguraDia} height={H - PAD_B} fill={foco === i ? "#f5f5f4" : "transparent"} />
                {e > 0 && <rect x={cx - barra - 1} y={y(e)} width={barra} height={H - PAD_B - y(e)} rx="2" fill={COR_ENTRADA} />}
                {s > 0 && <rect x={cx + 1} y={y(s)} width={barra} height={H - PAD_B - y(s)} rx="2" fill={COR_SAIDA} />}
                {(i === 0 || (i + 1) % 5 === 0) && (
                  <text x={cx} y={H - 6} textAnchor="middle" fontSize="11" fill="#78716c">{dia.dia.slice(8, 10)}</text>
                )}
              </g>
            );
          })}
        </svg>

        {d && (
          <div className="pointer-events-none absolute top-0 right-0 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs shadow-md">
            <p className="mb-1 font-semibold">{data(d.dia)}</p>
            <p>Entradas: <strong>{dinheiro(d.entradas)}</strong></p>
            <p>Saídas: <strong>{dinheiro(d.saidas)}</strong></p>
            {(Number(d.a_receber) > 0 || Number(d.a_pagar) > 0) && (
              <p className="mt-1 text-stone-500">Vence: +{dinheiro(d.a_receber)} / −{dinheiro(d.a_pagar)}</p>
            )}
          </div>
        )}
      </div>
    </figure>
  );
}
