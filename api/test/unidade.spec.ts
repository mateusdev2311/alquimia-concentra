import { IndiceCatalogo, ItemCatalogo, tokens } from '../src/catalogo/busca';
import { chaveLeitura, licoes, trocasDaIa } from '../src/ia/memoria';
import { interpretarLeitura } from '../src/ia/leitura';
import { chaveTelefone, normalizar } from '../src/comum/texto';
import { mensagemDeErro } from '../src/concentra/concentra.client';
import { cliente, formulaF9, itemOrcamento, numeroOrcamentoGerado, orcamento, produtoCadastro, produtoDeDescricao, valorMonetario } from '../src/concentra/formatos';
import { MODELO_PADRAO, renderizar, valoresDaMensagem } from '../src/orcamento/mensagem';
import { completarTipos, corpoGerarOrcamento, DadosOrcamento, ehCapsula, prescritorDoEnvio, resumoEnvio, unidadeNormalizada, validar } from '../src/orcamento/modelo';

describe('telefone', () => {
  it('casa o número do WhatsApp com o cadastro com e sem o nono dígito', () => {
    expect(chaveTelefone('5511991234567')).toBe('1191234567');
    expect(chaveTelefone('91234567', '011')).toBe('1191234567');
    expect(chaveTelefone('991234567', '11')).toBe('1191234567');
    expect(chaveTelefone('(11) 99123-4567')).toBe('1191234567');
  });

  it('não inventa chave sem DDD', () => {
    expect(chaveTelefone('91234567')).toBeNull();
    expect(chaveTelefone('123')).toBeNull();
  });
});

describe('formatos da Concentra', () => {
  it('lê "codigo@descricao@preco@unidade" e sinaliza cadastro zerado', () => {
    expect(produtoDeDescricao('00000637@PARACETAMOL@0.6831270803@G')).toEqual({
      codigo: '00000637',
      descricao: 'PARACETAMOL',
      preco: 0.6831270803,
      unidade: 'G',
      suspeito: false,
    });
    expect(produtoDeDescricao('00002859@PARACETAMOL@0.0000000000@')?.suspeito).toBe(true);
  });

  it('lê a fórmula F9 e o item de orçamento', () => {
    expect(formulaF9('CAPSULA ANTIOXIDANTE@0.00')).toEqual({ nome: 'CAPSULA ANTIOXIDANTE', preco: 0 });
    expect(itemOrcamento('MAGNESIO GLICINA 500.0000 MG')).toEqual({ texto: 'MAGNESIO GLICINA 500.0000 MG', nome: 'MAGNESIO GLICINA', quantidade: 500, unidade: 'MG' });
  });

  it('lê o orçamento da listagem e o da busca por número', () => {
    const lista = orcamento({ numero: '0963181', tipo: 'Gel', cliente: 'FULANA', valor: 53.5, vendedor: 'THAIS', cpf: '', descricao: 'x', itens: ['AC GLICOLICO 10.0000 %'] });
    expect(lista).toMatchObject({ numero: '0963181', tipo: 'Gel', valor: 53.5, cpf: null });
    const busca = orcamento({ descricao: '0964588@Cápsulas@FULANA@63.50@THAIS@', itens: [] });
    expect(busca).toMatchObject({ numero: '0964588', tipo: 'Cápsulas', cliente: 'FULANA', valor: 63.5 });
    expect(valorMonetario('R$ 1.234,50')).toBe(1234.5);
  });

  it('acha o número do orçamento criado na resposta do gerar_orcamento', () => {
    const base = { paciente: 'FULANA', fone: '11991234567', crm: '134501', items: [], valor_liquido: 51, valor_bruto: 51 };
    expect(numeroOrcamentoGerado(base)).toBeNull();
    expect(numeroOrcamentoGerado({ ...base, numero: '0966700' })).toBe('0966700');
    expect(numeroOrcamentoGerado({ ...base, ORC_NUM: 966700 })).toBe('966700');
    expect(numeroOrcamentoGerado({ ...base, nr_do_orcamento: ' 0966701 ' })).toBe('0966701');
    expect(numeroOrcamentoGerado({ ...base, numero: '', orcamento: '0000000' })).toBeNull();
  });

  it('monta o cliente com os telefones do DDD e as chaves de busca', () => {
    const c = cliente({ id: '000019', nome: 'FULANA DE TAL ', tel: '45678901 ', cel: '', ddd: '011', ultco: '20261021', cpf: '' });
    expect(c?.telefones).toEqual(['1145678901']);
    expect(c?.chavesTelefone).toEqual(['1145678901']);
    expect(c?.ultimaCompra?.toISOString().slice(0, 10)).toBe('2026-10-21');
    expect(c?.cpf).toBeNull();
  });

  it('calcula o preço do cadastro como custo × fator e lista as portarias marcadas', () => {
    const p = produtoCadastro({ codigo: '00101477', descricao: 'VIT D3', familia: '00', unidade: 'G  ', custo: 2, fator_de_preco: 3.5, portarias: { especial: true, psicotropico: false }, controlado: false, excluido: false, sinonimo: false, prod_principal_sin: '        ' });
    expect(p).toMatchObject({ preco: 7, unidade: 'G', controlado: true, portarias: ['especial'], principal: null });
  });

  it('reconhece o erro em HTTP 200, com ou sem lista em volta', () => {
    expect(mensagemDeErro([{ erro: 'Produto não encontrado' }])).toBe('Produto não encontrado');
    expect(mensagemDeErro({ erro: 'Acesso não autorizado' })).toBe('Acesso não autorizado');
    expect(mensagemDeErro([{ descricao: 'x' }])).toBeNull();
  });
});

describe('busca no cadastro', () => {
  const item = (codigo: string, descricao: string, extra: Partial<ItemCatalogo> = {}): ItemCatalogo => ({
    codigo,
    descricao,
    familia: '00',
    unidade: 'G',
    preco: 1,
    controlado: false,
    portarias: [],
    excluido: false,
    sinonimo: false,
    principal: null,
    ...extra,
  });
  const indice = new IndiceCatalogo();
  indice.carregar([
    item('1', 'VIT D3 (DIL.P/CAPSULA)'),
    item('2', 'VIT D3 PURA(P/NOTA FISCAL)'),
    item('3', 'GEL BASE (P/ ACIDO GLICOLICO)'),
    item('4', 'AC GLICOLICO', { unidade: 'ML' }),
    item('5', 'MAGNESIO GLICINA', { sinonimo: true, principal: '6' }),
    item('6', 'MAGNESIO QUELATO BUFFERED(USAR ESSE)'),
    item('7', 'VITAMINA C ANTIGA', { excluido: true }),
  ]);

  it('expande abreviações e junta letra + número', () => {
    expect(tokens('Vit. D 3')).toEqual(['VITAMINA', 'D3']);
    expect(tokens('Ác. hialurônico')).toEqual(['ACIDO', 'HIALURONICO']);
    expect(tokens('MAGNESIO 50 MG')).toEqual(['MAGNESIO', '50', 'MG']);
  });

  it('prefere o produto para receita ao "para nota fiscal"', () => {
    expect(indice.buscar('vitamina d3')[0].item.codigo).toBe('1');
  });

  it('não deixa a observação entre parênteses vencer o nome', () => {
    expect(indice.buscar('ácido glicólico')[0].item.codigo).toBe('4');
  });

  it('acha o produto pelo rótulo (nome para o cliente), sem repetir e sem driblar o "evitar"', () => {
    const comRotulo = new IndiceCatalogo();
    comRotulo.carregar([
      item('1', 'COLAG HIDROL TIPO II (DIL)', { descricaoRotulo: 'COLAGENO TIPO 2' }),
      item('2', 'COLAG HIDROL PURO(P/NOTA FISCAL)', { descricaoRotulo: 'COLAGENO TIPO 2 PURO' }),
      item('3', 'GLUCOSAMINA SULF'),
    ]);
    const achados = comRotulo.buscar('colageno tipo 2');
    expect(achados[0].item.codigo).toBe('1');
    expect(achados.filter((a) => a.item.codigo === '1')).toHaveLength(1);
    expect(comRotulo.tamanho).toBe(3);
    // Sem o rótulo, o nome da receita só casa de leve (confiança baixa, o atendente teria de conferir).
    const semRotulo = new IndiceCatalogo();
    semRotulo.carregar([item('1', 'COLAG HIDROL TIPO II (DIL)')]);
    expect(achados[0].pontuacao).toBeGreaterThan(0.9);
    expect(semRotulo.buscar('colageno tipo 2')[0]?.pontuacao ?? 0).toBeLessThan(0.6);
  });

  it('troca o sinônimo pelo produto principal', () => {
    const [a] = indice.buscar('magnésio glicina');
    expect(a.item.codigo).toBe('6');
    expect(a.viaSinonimo).toBe('MAGNESIO GLICINA');
  });

  it('ignora excluídos', () => {
    expect(indice.buscar('vitamina c').some((a) => a.item.codigo === '7')).toBe(false);
  });
});

describe('orçamento', () => {
  const dados = (): DadosOrcamento => ({
    clienteId: null,
    paciente: 'Maria da Silva',
    fone: '5511991234567',
    prescritor: 'Dr Fulano',
    crm: '0000134501',
    formulas: [
      {
        id: 'f1',
        tipoItem: 'manipulado',
        forma: 'Cápsulas',
        tipo: '010100',
        qsp: 60,
        unidadeQsp: 'caps',
        dose: null,
        posologia: 'tomar 1 ao dia',
        repete: null,
        componentes: [{ id: 'c1', lido: 'Vit D3 2000UI', codigo: '00101477', nome: 'VIT D3', dosagem: 2000, unidade: 'UI' }],
        excipiente: { codigo: '00000970', nome: 'EXCIPIENTE P/ CAPSULAS', dosagem: null, unidade: 'G' },
      },
      {
        id: 'f2',
        tipoItem: 'acabado',
        forma: 'Produto balcão',
        tipo: null,
        qsp: null,
        unidadeQsp: null,
        dose: null,
        posologia: null,
        repete: 1,
        quantidade: 2,
        componentes: [{ id: 'c2', lido: null, codigo: '10000219', nome: 'MINOXIDIL A 5% 100ML', dosagem: null, unidade: 'UN' }],
        excipiente: null,
      },
    ],
  });

  it('monta o corpo do gerar_orcamento como a documentação pede', () => {
    const corpo = corpoGerarOrcamento(dados());
    expect(corpo).toEqual({
      paciente: 'MARIA DA SILVA',
      fone: '11991234567',
      prescritor: 'DR FULANO',
      crm: '134501',
      formulas: [
        {
          qsp: 60,
          tipo: '010100',
          dose: 0,
          posologia: 'TOMAR 1 AO DIA',
          repete: 1,
          componentes: [{ nome: 'VIT D3', codigo: '00101477', dosagem: 2000, unidade: 'UI' }],
          excipiente: { codigo: '00000970', nome: 'EXCIPIENTE P/ CAPSULAS', dosagem: 60, unidade: 'G', descricao: 'EXCIPIENTE P/ CAPSULAS' },
        },
        {
          qsp: 2,
          dose: 0,
          posologia: 'USO CONFORME PRESCRIÇÃO',
          repete: 1,
          componentes: [{ nome: 'MINOXIDIL A 5% 100ML', codigo: '10000219', dosagem: 2, unidade: 'UN' }],
        },
      ],
    });
    expect(corpo).not.toHaveProperty('convenio');
  });

  it('aponta o que falta antes de enviar', () => {
    const d = dados();
    d.formulas[0].componentes[0].codigo = null;
    d.formulas[0].qsp = null;
    const erros = validar(d);
    expect(erros).toEqual(
      expect.arrayContaining([
        expect.stringContaining('QSP'),
        expect.stringContaining('escolha o produto no cadastro'),
      ]),
    );
    const completo = dados();
    completo.formulas[1].tipo = '090000';
    expect(validar(completo)).toEqual([]);
  });

  it('grava sem prescritor: receita cortada não barra o envio', () => {
    const d = dados();
    d.formulas[1].tipo = '090000';
    d.prescritor = '';
    d.crm = '';
    expect(validar(d)).toEqual([]);
    expect(corpoGerarOrcamento(d)).toMatchObject({ prescritor: '', crm: '' });
    // Com prescritor padrão no admin, ele entra no lugar.
    expect(corpoGerarOrcamento(d, { nome: 'Prescritor não informado', crm: '0099' })).toMatchObject({ prescritor: 'PRESCRITOR NÃO INFORMADO', crm: '99' });
    // Só o nome: vai o nome, sem CRM (o padrão não mistura com o que o atendente escreveu).
    expect(prescritorDoEnvio({ prescritor: 'dr fulano', crm: '' }, { nome: 'X', crm: '1' })).toEqual({ prescritor: 'DR FULANO', crm: '' });
    // Padrão vazio = em branco.
    expect(prescritorDoEnvio({ prescritor: ' ', crm: '' }, { nome: '', crm: '' })).toEqual({ prescritor: '', crm: '' });
  });

  it('resume o envio para a auditoria sem dados pessoais', () => {
    const r = resumoEnvio(corpoGerarOrcamento({ ...dados(), prescritor: '', crm: '' }));
    expect(r).toBe(
      'F1 tipo 010100 qsp 60 dose 0 · 00101477 2000 UI · exc 00000970 60 G | F2 tipo - qsp 2 dose 0 · 10000219 2 UN (sem prescritor)',
    );
    expect(r).not.toMatch(/MARIA|991234567/);
  });

  it('não deixa cápsula ir como excipiente (o Concentra quebra o cálculo)', () => {
    const completo = dados();
    completo.formulas[1].tipo = '090000';
    completo.formulas[0].excipiente = { codigo: '00000968', nome: 'CAPSULA 0 INCOLOR', dosagem: null, unidade: 'UN' };
    expect(validar(completo)).toEqual([expect.stringContaining('cápsula não vai como excipiente')]);
    expect(ehCapsula('CAPS.1 BRANCA/BRANCA')).toBe(true);
    expect(ehCapsula('Cápsula 0 verde')).toBe(true);
    expect(ehCapsula('EXCIPIENTE P/ CAPSULAS')).toBe(false);
    expect(ehCapsula('CAPSAICINA')).toBe(false);
  });

  it('não envia tipo sem código (o Concentra quebra sem o campo "tipo")', () => {
    const d = dados();
    expect(validar(d)).toEqual([expect.stringContaining('"Produto balcão" ainda não tem código')]);
    d.formulas[1].forma = null;
    expect(validar(d)).toEqual([expect.stringContaining('escolha o tipo')]);
  });

  it('completa o código do tipo cadastrado depois de o rascunho ser montado', () => {
    const d = dados();
    d.formulas[0].tipo = null;
    const completo = completarTipos(d, [
      { nome: 'Cápsulas', codigo: '010100' },
      { nome: 'Produto balcão', codigo: '' },
    ]);
    expect(completo.formulas.map((f) => f.tipo)).toEqual(['010100', null]);
    expect(d.formulas[0].tipo).toBeNull();
  });

  it('normaliza unidades escritas por extenso', () => {
    expect(unidadeNormalizada('mcg')).toBe('MCG');
    expect(unidadeNormalizada('miligramas')).toBe('MG');
    expect(unidadeNormalizada('bilhões')).toBe('BIL');
  });

  it('renderiza o modelo da mensagem, escondendo a seção sem número', () => {
    const valores = valoresDaMensagem({ dados: dados(), numero: null, valorLiquido: 142.9, valorBruto: 158, atendente: 'Thais' });
    const texto = renderizar(MODELO_PADRAO, valores);
    expect(texto).toContain('Olá, Maria!');
    expect(texto).not.toContain('nº');
    expect(texto).toContain('• Vit D3 2.000 UI');
    expect(texto).toContain('*2. Minoxidil A 5% 100ml* — 2 un.');
    expect(texto.replace(/ /g, ' ')).toContain('R$ 142,90');
    expect(renderizar('{{#numero}}nº {{numero}}{{/numero}} {{desconhecida}}', { ...valores, numero: '0964601' })).toBe('nº 0964601 {{desconhecida}}');
  });

  it('usa o rótulo do produto na mensagem quando a Concentra preencheu', () => {
    const rotulos = new Map([
      ['00101477', 'VITAMINA D3'],
      ['10000219', 'Minoxidil 5% Solução Capilar 100 mL'],
    ]);
    const texto = renderizar(MODELO_PADRAO, valoresDaMensagem({ dados: dados(), numero: null, valorLiquido: 142.9, valorBruto: 158, atendente: 'Thais', rotulos }));
    expect(texto).toContain('• Vitamina D3 2.000 UI');
    expect(texto).toContain('*2. Minoxidil 5% Solução Capilar 100 mL* — 2 un.');
    expect(texto).not.toContain('Vit D3');
  });

  it('lê o descricao_rotulo do cadastro de produtos (vazio = sem rótulo)', () => {
    const base = { codigo: '00101477', descricao: 'VIT D3 (DIL.P/CAPSULA)', familia: '00', unidade: 'G', custo: 1, fator_de_preco: 2 };
    expect(produtoCadastro({ ...base, descricao_rotulo: ' VITAMINA D3 ' })?.descricaoRotulo).toBe('VITAMINA D3');
    expect(produtoCadastro({ ...base, descricao_rotulo: '   ' })?.descricaoRotulo).toBeNull();
    expect(produtoCadastro(base)?.descricaoRotulo).toBeNull();
  });

  it('normaliza nomes como a Concentra', () => {
    expect(normalizar('  Ácido   hialurônico ')).toBe('ACIDO HIALURONICO');
  });
});

describe('leitura vinda da automação da Kentro', () => {
  it('aceita objeto, texto JSON e texto com ```json, e normaliza números em texto', () => {
    const base = { eh_receita: true, itens: [{ tipo_item: 'manipulado', quantidade_total: '1.000,5', componentes: [{ nome: 'Biotina', dosagem: '0.5', confianca: '0.9' }] }] };
    for (const entrada of [base, JSON.stringify(base), '```json\n' + JSON.stringify(base) + '\n```']) {
      const r = interpretarLeitura(entrada);
      expect(r?.itens[0].quantidade_total).toBe(1000.5);
      expect(r?.itens[0].componentes[0]).toMatchObject({ nome: 'Biotina', dosagem: 0.5, confianca: 0.9, texto_original: 'Biotina' });
    }
  });

  it('devolve null quando não é JSON', () => {
    expect(interpretarLeitura('desculpe, não consegui ler')).toBeNull();
    expect(interpretarLeitura(null)).toBeNull();
  });
});

describe('memória de casamentos', () => {
  it('chave do nome lido: sem dose, sem abreviação e sem depender da ordem', () => {
    expect(chaveLeitura('Vit D3 2.000UI', 'manipulado')).toBe('M:D3 VITAMINA');
    expect(chaveLeitura('Vitamina D 3 50.000 UI', 'manipulado')).toBe('M:D3 VITAMINA');
    expect(chaveLeitura('Cloridrato de Sertralina 50mg', 'manipulado')).toBe(chaveLeitura('Sertralina HCl', 'manipulado'));
    expect(chaveLeitura('Minoxidil 5%', 'manipulado')).toBe('M:MINOXIDIL');
    // Produto acabado: a dose distingue o produto.
    expect(chaveLeitura('Omeprazol 20 mg', 'acabado')).not.toBe(chaveLeitura('Omeprazol 40 mg', 'acabado'));
    expect(chaveLeitura('2.000 UI', 'manipulado')).toBeNull();
  });

  const orcamento = (componentes: object[], tipoItem = 'manipulado') =>
    ({ formulas: [{ tipoItem, componentes }] }) as unknown as Parameters<typeof licoes>[0];

  it('aprende só o que veio da leitura e tem código', () => {
    const l = licoes(
      orcamento([
        { lido: 'Vit D3 2.000UI', chave: 'M:D3 VITAMINA', codigo: '1', sugerido: '2' },
        { lido: 'Biotina 1%', chave: 'M:BIOTINA', codigo: '3', sugerido: '3' },
        { lido: null, codigo: '4' },
        { lido: 'Coisa ilegível', codigo: null },
      ]),
    );
    expect(l).toEqual([
      { chave: 'M:D3 VITAMINA', codigo: '1' },
      { chave: 'M:BIOTINA', codigo: '3' },
    ]);
  });

  it('lista as trocas do atendente, as mais repetidas primeiro', () => {
    const troca = { lido: 'Vit D3 2.000UI', sugerido: '2', codigo: '1' };
    const trocas = trocasDaIa([
      orcamento([troca, { lido: 'Biotina 1%', sugerido: '3', codigo: '3' }]),
      orcamento([{ ...troca, lido: 'Vitamina D3 5.000 UI' }, { lido: 'Zinco', sugerido: '5', codigo: '6' }]),
    ]);
    expect(trocas).toEqual([
      { lido: 'Vit D3 2.000UI', sugerido: '2', escolhido: '1', vezes: 2 },
      { lido: 'Zinco', sugerido: '5', escolhido: '6', vezes: 1 },
    ]);
  });
});
