import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { CatalogoService } from '../src/catalogo/catalogo.service';
import { criarAppDeTeste, fetchFalso, limparBanco } from './app';

const prisma = new PrismaClient();
let H: Record<string, string> = {};
let chaveAdmin = '';

const DADOS = {
  clienteId: null,
  paciente: 'MARIA TESTE',
  fone: '5511991234567',
  prescritor: 'DR FULANO',
  crm: '134501',
  formulas: [
    {
      id: 'f1',
      tipoItem: 'manipulado',
      forma: 'Cápsulas',
      tipo: '010100',
      qsp: 60,
      unidadeQsp: 'caps',
      dose: null,
      posologia: null,
      repete: 1,
      componentes: [{ id: 'c1', lido: null, codigo: '00101477', nome: 'VIT D3', dosagem: 2000, unidade: 'UI' }],
      excipiente: null,
    },
  ],
};

const LEITURA = {
  eh_receita: true,
  legivel: true,
  paciente: 'Joãozinho Teste',
  prescritor: 'Dra Beltrana',
  conselho: 'CRM',
  numero_conselho: '0000134501',
  uf_conselho: 'SP',
  data_receita: null,
  controle_especial: false,
  observacoes: null,
  itens: [
    {
      tipo_item: 'manipulado',
      forma_farmaceutica: 'cápsula',
      quantidade_total: '30',
      unidade_quantidade: 'caps',
      posologia: '1 ao dia',
      componentes: [{ nome: 'Vitamina D3', dosagem: 2000, unidade: 'ui', texto_original: 'Vit D3 2.000UI', confianca: '0.95' }],
      nome_produto: null,
      apresentacao: null,
      quantidade_embalagens: null,
      confianca: 0.9,
      observacao: null,
    },
  ],
};

let gerar: () => unknown;
const falso = fetchFalso({
  concentra: (funcao, corpo) => {
    if (funcao === 'gerar_orcamento') return gerar();
    if (funcao === 'retornar_tipos_receita') {
      return [
        { codigo: '010100', descricao: 'CÁPSULAS' },
        { codigo: '020100', descricao: 'SUBST.PURA LIQ.' },
        { codigo: '090000', descricao: 'PRODUTO BALCAO' },
        { codigo: '070100', descricao: 'FLORAIS' },
      ];
    }
    if (funcao === 'retorna_dados_completos_orcamento' && corpo.orc_num === '0964601') {
      return {
        orcamento: '0964601', data: '2026-12-02', nome_paciente: 'MARIA TESTE', prescritor: 'DR FULANO', crm: '134501',
        logradouro: 'RUA X', numero: '100', custo: 50, valor: 142.9, desconto: 0, qsp: 60, unidade: 'CAPSULA',
        posologia: '1 AO DIA', entrega_retirada: 0,
        componentes: [{ cod: '00101477', descricao: 'VIT D3 (DIL.P/CAPSULA)', qtd: 2000, unidade: 'UI', controlado: false, lote: 'L1', fornecedor: '1' }],
      };
    }
    if (funcao === 'listar_orcamento_por_numero' && corpo.orcamento === '') {
      return [
        { numero: '0964601', tipo: 'Cápsulas', cliente: 'MARIA TESTE', valor: 142.9, vendedor: 'X', cpf: '', descricao: '', itens: [] },
        { numero: '0964590', tipo: 'Cápsulas', cliente: 'MARIA TESTE', valor: 80, vendedor: 'X', cpf: '', descricao: '', itens: [] },
      ];
    }
    return [{ erro: 'Nenhum registro encontrado para: X' }];
  },
});

const chamadasGerar = () => falso.chamadas.filter((c) => c.corpo.funcao === 'gerar_orcamento');

/** A auditoria grava em segundo plano: espera o evento aparecer. */
async function eventoDe(acao: string) {
  for (let i = 0; i < 40; i++) {
    const e = await prisma.evento.findFirst({ where: { acao } });
    if (e) return e;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`evento ${acao} não gravado`);
}

let app: INestApplication;

beforeAll(async () => {
  app = await criarAppDeTeste({}, { fetch: falso.fetch });
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await limparBanco(prisma);
  falso.chamadas.length = 0;
  // Ativação pela extensão de admin: as chaves só existem a partir daqui.
  const ativacao = await request(app.getHttpServer()).post('/v1/ativacao').expect(201);
  chaveAdmin = ativacao.body.chaveAdmin;
  H = { 'X-Alquimia-Chave': ativacao.body.chaveAtendimento, 'X-Kentro-Usuario-Id': '7', 'X-Kentro-Usuario-Nome': encodeURIComponent('Thaís') };
  gerar = () => [{ paciente: 'MARIA TESTE', fone: '11991234567', prescritor: 'DR FULANO', crm: '134501', items: [], valor_liquido: 142.9, valor_bruto: 158 }];
});

async function rascunhoCompleto(): Promise<string> {
  const criado = await request(app.getHttpServer()).post('/v1/rascunhos').set(H).send({ chatId: '55', telefone: '5511991234567' }).expect(201);
  await request(app.getHttpServer()).put(`/v1/rascunhos/${criado.body.id}`).set(H).send({ dados: DADOS }).expect(200);
  return criado.body.id;
}

describe('acesso', () => {
  it('recusa sem chave e separa a chave de admin', async () => {
    await request(app.getHttpServer()).get('/v1/status').expect(401);
    await request(app.getHttpServer()).get('/v1/admin/status').set(H).expect(403);
    await request(app.getHttpServer()).get('/v1/admin/status').set({ 'X-Alquimia-Chave': chaveAdmin }).expect(200);
  });

  it('ativa uma vez só e troca a chave de atendimento', async () => {
    const r = await request(app.getHttpServer()).post('/v1/ativacao').expect(409);
    expect(r.body.erro.codigo).toBe('JA_ATIVADA');
    const nova = await request(app.getHttpServer()).post('/v1/admin/chaves/atendimento').set({ 'X-Alquimia-Chave': chaveAdmin }).expect(201);
    await request(app.getHttpServer()).get('/v1/status').set(H).expect(401);
    await request(app.getHttpServer()).get('/v1/status').set({ 'X-Alquimia-Chave': nova.body.chaveAtendimento }).expect(200);
  });

  it('"não encontrado" da Concentra (HTTP 200 + erro) vira lista vazia', async () => {
    const r = await request(app.getHttpServer()).get('/v1/orcamentos?busca=FULANA').set(H).expect(200);
    expect(r.body.orcamentos).toEqual([]);
  });

  it('traz os códigos dos tipos do Concentra sem gravar', async () => {
    const r = await request(app.getHttpServer()).post('/v1/admin/tipos/concentra').set({ 'X-Alquimia-Chave': chaveAdmin }).expect(201);
    expect(r.body.total).toBe(4);
    const codigo = (nome: string) => r.body.tipos.find((t: { nome: string }) => t.nome === nome)?.codigo;
    expect(codigo('Cápsulas')).toBe('010100');
    expect(codigo('Subst.pura líq.')).toBe('020100');
    expect(codigo('Produto balcão')).toBe('090000');
    expect(r.body.novos).toEqual([{ nome: 'FLORAIS', codigo: '070100', categoria: 'manipulado', apelidos: [] }]);
    expect(r.body.semPar).toContain('Creme');
    const salvo = await request(app.getHttpServer()).get('/v1/admin/config').set({ 'X-Alquimia-Chave': chaveAdmin }).expect(200);
    expect(salvo.body.tipos.find((t: { nome: string }) => t.nome === 'Cápsulas').codigo).toBe('');
  });

  it('busca pelo nome completa com a listagem dos últimos 11 dias', async () => {
    const r = await request(app.getHttpServer()).get('/v1/orcamentos?busca=maria').set(H).expect(200);
    expect(r.body.orcamentos.map((o: { numero: string }) => o.numero)).toEqual(['0964601', '0964590']);
  });
});

describe('detalhes do orçamento', () => {
  it('traz o orçamento completo sem custo nem endereço', async () => {
    const r = await request(app.getHttpServer()).get('/v1/orcamentos/0964601').set(H).expect(200);
    expect(r.body.orcamento).toMatchObject({ orcamento: '0964601', nome_paciente: 'MARIA TESTE', valor: 142.9, posologia: '1 AO DIA' });
    expect(r.body.orcamento).not.toHaveProperty('custo');
    expect(r.body.orcamento).not.toHaveProperty('logradouro');
    expect(r.body.orcamento.componentes).toEqual([{ cod: '00101477', descricao: 'VIT D3 (DIL.P/CAPSULA)', qtd: 2000, unidade: 'UI', controlado: false }]);
    expect(falso.chamadas.find((c) => c.corpo.funcao === 'retorna_dados_completos_orcamento')?.corpo).toMatchObject({ orc_num: '0964601' });
  });

  it('número que não existe dá 404 e número estranho dá 400', async () => {
    await request(app.getHttpServer()).get('/v1/orcamentos/0000001').set(H).expect(404);
    await request(app.getHttpServer()).get('/v1/orcamentos/12%3B').set(H).expect(400);
  });
});

describe('envio ao Concentra', () => {
  it('exige a confirmação do atendente', async () => {
    const id = await rascunhoCompleto();
    await request(app.getHttpServer()).post(`/v1/rascunhos/${id}/enviar`).set(H).send({ confirmado: false }).expect(400);
    expect(chamadasGerar()).toHaveLength(0);
  });

  it('grava uma vez, acha o número pelo valor e monta a mensagem', async () => {
    const id = await rascunhoCompleto();
    const r = await request(app.getHttpServer()).post(`/v1/rascunhos/${id}/enviar`).set(H).send({ confirmado: true }).expect(201);
    expect(r.body.resultado).toMatchObject({ numero: '0964601', valorLiquido: 142.9, valorBruto: 158 });
    expect(r.body.resultado.mensagem).toContain('nº 0964601');
    expect(chamadasGerar()).toHaveLength(1);
    expect(chamadasGerar()[0].corpo).toMatchObject({ paciente: 'MARIA TESTE', fone: '11991234567', crm: '134501' });
    expect(chamadasGerar()[0].corpo).not.toHaveProperty('convenio');

    const enviado = await prisma.orcamentoEnviado.findFirstOrThrow();
    expect(enviado).toMatchObject({ numero: '0964601', usuarioId: '7', usuarioNome: 'Thaís', formulas: 1, componentes: 1, origem: 'manual' });

    // Some de "em montagem" e aparece em "enviados" no painel do atendimento.
    const painel = await request(app.getHttpServer()).post('/v1/painel').set(H).send({ chatId: '55' }).expect(201);
    expect(painel.body.rascunhos).toHaveLength(0);
    expect(painel.body.enviados).toEqual([expect.objectContaining({ id, numero: '0964601', valorLiquido: 142.9 })]);

    // De novo: não grava outra vez.
    await request(app.getHttpServer()).post(`/v1/rascunhos/${id}/enviar`).set(H).send({ confirmado: true }).expect(409);
    expect(chamadasGerar()).toHaveLength(1);
  });

  it('usa o número que vem na resposta, sem procurar na listagem', async () => {
    const id = await rascunhoCompleto();
    gerar = () => [{ paciente: 'MARIA TESTE', items: [], valor_liquido: 142.9, valor_bruto: 158, numero: '0966800' }];
    const r = await request(app.getHttpServer()).post(`/v1/rascunhos/${id}/enviar`).set(H).send({ confirmado: true }).expect(201);
    expect(r.body.resultado).toMatchObject({ numero: '0966800', valorLiquido: 142.9 });
    expect(r.body.resultado.mensagem).toContain('nº 0966800');
    expect(falso.chamadas.filter((c) => c.corpo.funcao === 'listar_orcamento_por_numero')).toHaveLength(0);
    expect(await prisma.orcamentoEnviado.findFirstOrThrow()).toMatchObject({ numero: '0966800' });
  });

  it('usa o rótulo do produto na mensagem ao cliente', async () => {
    await prisma.produto.create({
      data: { codigo: '00101477', descricao: 'VIT D3 (DIL.P/CAPSULA)', descricaoRotulo: 'VITAMINA D3', familia: '00', unidade: 'G', preco: 1, controlado: false, portarias: [], excluido: false, sinonimo: false },
    });
    const id = await rascunhoCompleto();
    const r = await request(app.getHttpServer()).post(`/v1/rascunhos/${id}/enviar`).set(H).send({ confirmado: true }).expect(201);
    expect(r.body.resultado.mensagem).toContain('• Vitamina D3 2.000 UI');
    // O Concentra continua recebendo o código; o nome interno não muda no envio.
    expect(chamadasGerar()[0].corpo).toMatchObject({ formulas: [{ componentes: [{ codigo: '00101477' }] }] });
  });

  it('sem resposta da Concentra: não repete e bloqueia o reenvio sem "forçar"', async () => {
    const id = await rascunhoCompleto();
    gerar = () => 'cair';
    const r = await request(app.getHttpServer()).post(`/v1/rascunhos/${id}/enviar`).set(H).send({ confirmado: true }).expect(503);
    expect(r.body.erro.codigo).toBe('ENVIO_INCERTO');
    expect(chamadasGerar()).toHaveLength(1);

    gerar = () => [{ valor_liquido: 142.9, valor_bruto: 142.9 }];
    const bloqueado = await request(app.getHttpServer()).post(`/v1/rascunhos/${id}/enviar`).set(H).send({ confirmado: true }).expect(409);
    expect(bloqueado.body.erro.codigo).toBe('ENVIO_INCERTO');
    expect(chamadasGerar()).toHaveLength(1);

    await request(app.getHttpServer()).post(`/v1/rascunhos/${id}/enviar`).set(H).send({ confirmado: true, forcar: true }).expect(201);
    expect(chamadasGerar()).toHaveLength(2);
  });

  it('tipo sem código não chega à Concentra', async () => {
    const criado = await request(app.getHttpServer()).post('/v1/rascunhos').set(H).send({ chatId: '57' }).expect(201);
    const semCodigo = { ...DADOS, formulas: DADOS.formulas.map((f) => ({ ...f, tipo: null })) };
    await request(app.getHttpServer()).put(`/v1/rascunhos/${criado.body.id}`).set(H).send({ dados: semCodigo }).expect(200);
    const r = await request(app.getHttpServer()).post(`/v1/rascunhos/${criado.body.id}/enviar`).set(H).send({ confirmado: true }).expect(422);
    expect(r.body.erro.mensagem).toContain('ainda não tem código');
    expect(chamadasGerar()).toHaveLength(0);
  });

  it('orçamento incompleto não chega à Concentra', async () => {
    const criado = await request(app.getHttpServer()).post('/v1/rascunhos').set(H).send({ chatId: '56' }).expect(201);
    const r = await request(app.getHttpServer()).post(`/v1/rascunhos/${criado.body.id}/enviar`).set(H).send({ confirmado: true }).expect(422);
    expect(r.body.erros.length).toBeGreaterThan(0);
    expect(chamadasGerar()).toHaveLength(0);
    const evento = await eventoDe('orcamento.envio_barrado');
    expect(evento).toMatchObject({ alvo: criado.body.id, usuarioId: '7' });
    expect((evento.detalhes as { motivo: string }).motivo).toContain('Informe o nome do paciente');
  });

  it('recusa da Concentra fica na auditoria com o motivo, sem dados do paciente', async () => {
    const id = await rascunhoCompleto();
    const controlado = { ...DADOS, controleEspecial: true };
    await request(app.getHttpServer()).put(`/v1/rascunhos/${id}`).set(H).send({ dados: controlado }).expect(200);
    gerar = () => [{ erro: 'Produto controlado sem dados para MARIA TESTE fone 11991234567' }];
    const r = await request(app.getHttpServer()).post(`/v1/rascunhos/${id}/enviar`).set(H).send({ confirmado: true }).expect(422);
    expect(r.body.erro.codigo).toBe('CONCENTRA_RECUSOU');

    const evento = await eventoDe('orcamento.envio_recusado');
    expect(evento.alvo).toBe(id);
    expect(evento.detalhes).toMatchObject({ controlado: true, codigo: 'CONCENTRA_RECUSOU', itens: 1 });
    const motivo = (evento.detalhes as { motivo: string }).motivo;
    expect(motivo).toBe('Produto controlado sem dados para [paciente] [paciente] fone [número]');
  });
});

describe('receita → orçamento (leitura pela IA da Kentro)', () => {
  async function prepararCadastro() {
    await prisma.produto.createMany({
      data: [
        { codigo: '00101477', descricao: 'VIT D3 (DIL.P/CAPSULA)', familia: '00', unidade: 'G', preco: 1, controlado: false, portarias: [], excluido: false, sinonimo: false },
        { codigo: '00050337', descricao: 'VIT D3 PURA(P/NOTA FISCAL)', familia: '00', unidade: 'G', preco: 1, controlado: false, portarias: [], excluido: false, sinonimo: false },
      ],
    });
    await prisma.prescritor.create({ data: { chave: 'CRM-SP-134501', conselho: 'CRM', uf: 'SP', numero: '134501', nome: 'DRA BELTRANA CADASTRADA' } });
    await app.get(CatalogoService).recarregar();
    const leitura = await request(app.getHttpServer()).get('/v1/admin/leitura').set({ 'X-Alquimia-Chave': chaveAdmin }).expect(200);
    expect(leitura.body.instrucao).toContain('Responda SOMENTE com um JSON');
    return new URL(leitura.body.url).pathname;
  }

  it('pelo cartão: rascunho "lendo", a automação devolve o JSON e o orçamento fica pronto para revisar', async () => {
    const caminho = await prepararCadastro();
    const r = await request(app.getHttpServer())
      .post('/v1/rascunhos/aguardar-leitura')
      .set(H)
      .send({ chatId: '57', telefone: '5511991234567', nomeContato: 'Mãe do Joãozinho', arquivo: { referencia: '8821', mimetype: 'image/jpeg', nome: 'receita.jpg' } })
      .expect(201);
    expect(r.body).toMatchObject({ status: 'lendo', novo: true });

    // A mesma foto de novo não dispara outra leitura.
    const repetida = await request(app.getHttpServer()).post('/v1/rascunhos/aguardar-leitura').set(H).send({ chatId: '57', arquivo: { referencia: '8821' } }).expect(201);
    expect(repetida.body).toMatchObject({ id: r.body.id, novo: false });

    // O que a automação manda: o resultado do aiProcessFile vem como TEXTO (variável serializada), às vezes com ```json.
    await request(app.getHttpServer())
      .post(caminho)
      .send({ chatId: 57, rascunhoId: r.body.id, leitura: '```json\n' + JSON.stringify(LEITURA) + '\n```', arquivoId: 8821, clienteId: '' })
      .expect(200);

    const pronto = (await request(app.getHttpServer()).get(`/v1/rascunhos/${r.body.id}`).set(H).expect(200)).body;
    expect(pronto.status).toBe('pronto');
    const [formula] = pronto.dados.formulas;
    expect(formula).toMatchObject({ tipoItem: 'manipulado', forma: 'Cápsulas', qsp: 30 });
    expect(formula.componentes[0]).toMatchObject({ codigo: '00101477', dosagem: 2000, unidade: 'UI', lido: 'Vit D3 2.000UI', confianca: 0.95 });
    expect(pronto.dados).toMatchObject({ prescritor: 'DRA BELTRANA CADASTRADA', crm: '134501', paciente: 'JOAOZINHO TESTE' });
  });

  it('pré-montagem: a mensagem recebida cria o rascunho sozinha, uma vez por arquivo', async () => {
    const caminho = await prepararCadastro();
    const corpo = { chatId: '58', leitura: LEITURA, arquivoId: '9001', telefone: '5511991234567', rascunhoId: '' };
    const a = await request(app.getHttpServer()).post(caminho).send(corpo).expect(200);
    const b = await request(app.getHttpServer()).post(caminho).send(corpo).expect(200);
    expect(a.body.status).toBe('pronto');
    expect(b.body.id).toBe(a.body.id);
    const lista = await request(app.getHttpServer()).get('/v1/rascunhos?chatId=58').set(H).expect(200);
    expect(lista.body.rascunhos).toHaveLength(1);
    expect(lista.body.rascunhos[0].origem).toBe('automacao');
  });

  it('aprende com a troca do atendente: a próxima receita com o mesmo ativo já vem com o produto escolhido', async () => {
    const caminho = await prepararCadastro();
    const ler = async (corpo: object) => {
      const r = await request(app.getHttpServer()).post(caminho).send(corpo).expect(200);
      return (await request(app.getHttpServer()).get(`/v1/rascunhos/${r.body.id}`).set(H).expect(200)).body;
    };
    const lido = await ler({ chatId: '60', leitura: LEITURA, arquivoId: '9100', telefone: '5511991234567' });
    expect(lido.dados.formulas[0].componentes[0]).toMatchObject({ codigo: '00101477', sugerido: '00101477', aprendido: null });

    // O atendente troca a matéria-prima sugerida e envia.
    const [formula] = lido.dados.formulas;
    const trocado = {
      ...lido.dados,
      formulas: [{ ...formula, tipo: '010100', componentes: [{ ...formula.componentes[0], codigo: '00050337', nome: 'VIT D3 PURA(P/NOTA FISCAL)' }] }],
    };
    await request(app.getHttpServer()).put(`/v1/rascunhos/${lido.id}`).set(H).send({ dados: trocado }).expect(200);
    await request(app.getHttpServer()).post(`/v1/rascunhos/${lido.id}/enviar`).set(H).send({ confirmado: true }).expect(201);

    // Outra receita, escrita de outro jeito ("Vitamina D3 50.000 UI"): a dose não muda o produto.
    const outra = { ...LEITURA, itens: [{ ...LEITURA.itens[0], componentes: [{ ...LEITURA.itens[0].componentes[0], dosagem: 50000, texto_original: 'Vitamina D3 50.000 UI' }] }] };
    const segunda = await ler({ chatId: '61', leitura: outra, arquivoId: '9101', telefone: '5511991234567' });
    const componente = segunda.dados.formulas[0].componentes[0];
    expect(componente).toMatchObject({ codigo: '00050337', aprendido: 1, alerta: null });
    // A busca continua nas alternativas, sem repetir o escolhido.
    expect(componente.alternativas.map((a: { codigo: string }) => a.codigo)).toEqual(['00050337', '00101477']);

    // O painel do admin mostra a troca.
    const painel = await request(app.getHttpServer()).get('/v1/admin/painel').set({ 'X-Alquimia-Chave': chaveAdmin }).expect(200);
    expect(painel.body.trocas).toEqual([
      { lido: 'Vit D3 2.000UI', sugerido: '00101477', sugeridoNome: 'VIT D3 (DIL.P/CAPSULA)', escolhido: '00050337', escolhidoNome: 'VIT D3 PURA(P/NOTA FISCAL)', vezes: 1 },
    ]);
  });

  it('recusa token errado e leitura que não é JSON', async () => {
    const caminho = await prepararCadastro();
    await request(app.getHttpServer()).post('/v1/kentro/leitura/token-errado').send({ chatId: '59', leitura: {} }).expect(401);
    const r = await request(app.getHttpServer()).post(caminho).send({ chatId: '59', leitura: 'não consegui ler a imagem' }).expect(200);
    expect(r.body.status).toBe('erro');
  });
});
