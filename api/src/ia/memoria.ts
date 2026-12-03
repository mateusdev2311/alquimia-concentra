// Memória de casamentos: o produto que a farmácia escolheu para cada jeito de escrever um ativo.
// A busca por nome parecido não sabe qual diluição, sal ou fornecedor a farmácia usa; o atendente sabe.
// Cada orçamento enviado ensina; na próxima receita com o mesmo nome, vem o produto escolhido.
import { Injectable, Logger } from '@nestjs/common';
import { tokens } from '../catalogo/busca';
import { PrismaService } from '../comum/prisma.service';
import { DadosOrcamento } from '../orcamento/modelo';

/** Unidades e palavras de dose: não fazem parte do nome do ativo. */
const DOSE = new Set(['MG', 'MCG', 'UG', 'G', 'KG', 'UI', 'ML', 'L', 'UN', '%', 'BIL', 'UFC', 'BILHOES', 'DOSE', 'DOSES']);

/**
 * Chave do nome lido: as palavras, sem dose, em ordem alfabética (a ordem muda de receita para receita:
 * "Cloridrato de Sertralina" e "Sertralina HCl" dão a mesma chave). Em produto acabado a dose fica:
 * "Omeprazol 20 mg" e "Omeprazol 40 mg" são produtos diferentes.
 */
export function chaveLeitura(texto: string | null | undefined, tipoItem: 'manipulado' | 'acabado'): string | null {
  let palavras = tokens(texto ?? '');
  if (tipoItem === 'manipulado') palavras = palavras.filter((t) => !/^\d/.test(t) && !DOSE.has(t));
  const unicas = [...new Set(palavras)].sort();
  if (!unicas.length) return null;
  return `${tipoItem === 'acabado' ? 'A' : 'M'}:${unicas.join(' ')}`;
}

export interface Aprendido {
  codigo: string;
  vezes: number;
}

/** O que ensinar a partir de um orçamento enviado: só componentes que vieram da leitura da IA. */
export function licoes(dados: DadosOrcamento): { chave: string; codigo: string }[] {
  const saida = new Map<string, { chave: string; codigo: string }>();
  for (const f of dados.formulas ?? []) {
    for (const c of f.componentes ?? []) {
      if (c.lido == null || !c.codigo) continue;
      const chaves = [c.chave ?? null, chaveLeitura(c.lido, f.tipoItem)];
      for (const chave of chaves) if (chave) saida.set(`${chave}|${c.codigo}`, { chave, codigo: c.codigo });
    }
  }
  return [...saida.values()];
}

export interface Troca {
  lido: string;
  sugerido: string | null;
  escolhido: string | null;
  vezes: number;
}

/**
 * Componentes lidos pela IA em que o atendente trocou o produto sugerido (ou removeu o código),
 * agrupados pelo que foi lido. Os mais frequentes primeiro: é por eles que a busca deve melhorar.
 * O componente apagado pelo atendente não aparece (não sobra no orçamento).
 */
export function trocasDaIa(orcamentos: DadosOrcamento[]): Troca[] {
  const grupos = new Map<string, Troca>();
  for (const dados of orcamentos) {
    for (const f of dados.formulas ?? []) {
      for (const c of f.componentes ?? []) {
        if (c.lido == null || c.sugerido === undefined || c.sugerido === c.codigo) continue;
        const chave = `${chaveLeitura(c.lido, f.tipoItem) ?? c.lido}|${c.sugerido}|${c.codigo}`;
        const atual = grupos.get(chave);
        if (atual) atual.vezes++;
        else grupos.set(chave, { lido: c.lido, sugerido: c.sugerido ?? null, escolhido: c.codigo ?? null, vezes: 1 });
      }
    }
  }
  return [...grupos.values()].sort((a, b) => b.vezes - a.vezes);
}

@Injectable()
export class MemoriaCasamentos {
  private readonly logger = new Logger('Memoria');

  constructor(private readonly prisma: PrismaService) {}

  /**
   * O produto escolhido para cada chave: o mais usado; no empate, o mais recente
   * (a farmácia pode ter trocado de fornecedor ou de diluição).
   */
  async consultar(chaves: string[]): Promise<Map<string, Aprendido>> {
    const unicas = [...new Set(chaves.filter(Boolean))];
    const mapa = new Map<string, Aprendido>();
    if (!unicas.length) return mapa;
    const linhas = await this.prisma.casamentoAprendido.findMany({
      where: { chave: { in: unicas } },
      orderBy: [{ vezes: 'desc' }, { ultimoUso: 'desc' }],
    });
    for (const l of linhas) if (!mapa.has(l.chave)) mapa.set(l.chave, { codigo: l.codigo, vezes: l.vezes });
    return mapa;
  }

  async aprender(dados: DadosOrcamento, quando = new Date()): Promise<number> {
    const lista = licoes(dados);
    for (const { chave, codigo } of lista) {
      await this.prisma.casamentoAprendido.upsert({
        where: { chave_codigo: { chave, codigo } },
        create: { chave, codigo, vezes: 1, ultimoUso: quando },
        update: { vezes: { increment: 1 }, ultimoUso: quando },
      });
    }
    return lista.length;
  }

  /** Na primeira subida com a memória vazia, aprende com os orçamentos enviados que ainda estão guardados (30 dias). */
  async semearSeVazia(): Promise<void> {
    if ((await this.prisma.casamentoAprendido.count()) > 0) return;
    const enviados = await this.prisma.rascunho.findMany({ where: { status: 'enviado', origem: { not: 'manual' } }, orderBy: { atualizadoEm: 'asc' } });
    let n = 0;
    for (const r of enviados) n += await this.aprender(r.dados as unknown as DadosOrcamento, r.atualizadoEm);
    if (n) this.logger.log(`Memória iniciada com ${n} escolhas de ${enviados.length} orçamentos enviados`);
  }
}
