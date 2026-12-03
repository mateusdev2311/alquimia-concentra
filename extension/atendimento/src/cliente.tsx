import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { mensagemDeErro } from '../../comum/api';
import { Aviso, Avatar, Carregando, Secao, Vazio } from '../../comum/componentes';
import { dinheiro, diaLongo } from '../../comum/formato';
import { Icone } from '../../comum/icones';
import { avisar } from '../../comum/omni';
import type { Contexto } from './app';
import type { Cliente, Orcamento, Painel } from './tipos';

function telefone(t: string): string {
  const d = t.replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return t;
}

function cpf(c: string): string {
  const d = c.replace(/\D/g, '');
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : c;
}

function endereco(c: Cliente): string | null {
  const e = c.endereco;
  if (!e) return null;
  const linha = [e.logradouro, e.numero].filter(Boolean).join(', ');
  return [linha, e.complemento, e.bairro, [e.cidade, e.uf].filter(Boolean).join('/'), e.cep].filter(Boolean).join(' · ') || null;
}

export function CartaoCliente({ cliente }: { cliente: Cliente }) {
  const end = endereco(cliente);
  return (
    <>
      <div class="kt-nome-cliente">
        <Avatar nome={cliente.nome} tamanho={32} />
        <strong>{cliente.nome}</strong>
      </div>
      <dl class="kt-dados">
        {cliente.telefones.length > 0 && (
          <>
            <dt>Telefone</dt>
            <dd>{cliente.telefones.map(telefone).join(' · ')}</dd>
          </>
        )}
        {cliente.cpf && (
          <>
            <dt>CPF</dt>
            <dd>{cpf(cliente.cpf)}</dd>
          </>
        )}
        {cliente.email && (
          <>
            <dt>E-mail</dt>
            <dd>{cliente.email}</dd>
          </>
        )}
        {end && (
          <>
            <dt>Endereço</dt>
            <dd>{end}</dd>
          </>
        )}
        {cliente.nascimento && (
          <>
            <dt>Nascimento</dt>
            <dd>{cliente.nascimento}</dd>
          </>
        )}
        {cliente.ultimaCompra && (
          <>
            <dt>Última compra</dt>
            <dd>{diaLongo(cliente.ultimaCompra)}</dd>
          </>
        )}
        <dt>Código</dt>
        <dd>
          <code>{cliente.id}</code>
        </dd>
      </dl>
    </>
  );
}

interface ComponenteOrcamento {
  cod?: string;
  descricao?: string;
  qtd?: number | string;
  unidade?: string;
  controlado?: boolean;
}

type DetalheOrcamento = Record<string, unknown> & { componentes?: ComponenteOrcamento[] };

const CAMPOS_ORCAMENTO: [string, string][] = [
  ['data', 'Data'],
  ['data_validade', 'Validade'],
  ['nome_paciente', 'Paciente'],
  ['fone_paciente', 'Telefone'],
  ['prescritor', 'Prescritor'],
  ['crm', 'CRM'],
  ['tipo_formula', 'Tipo'],
  ['posologia', 'Posologia'],
  ['nome_vendedor', 'Vendedor'],
  ['desc_confirmador', 'Confirmador'],
  ['descricao_fil', 'Filial'],
  ['dt_retirada', 'Retirada'],
];

function dataBr(v: unknown): string {
  const s = String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}

function DetalhesOrcamento({ numero, api }: { numero: string; api: Contexto['api'] }) {
  const [estado, setEstado] = useState<{ tipo: 'buscando' } | { tipo: 'erro'; mensagem: string } | { tipo: 'ok'; dados: DetalheOrcamento } | null>(null);
  const [aberto, setAberto] = useState(false);

  const alternar = async () => {
    const abrir = !aberto;
    setAberto(abrir);
    if (!abrir || estado?.tipo === 'ok' || estado?.tipo === 'buscando') return;
    setEstado({ tipo: 'buscando' });
    try {
      const r = await api<{ orcamento: DetalheOrcamento }>(`/v1/orcamentos/${encodeURIComponent(numero)}`);
      setEstado({ tipo: 'ok', dados: r.orcamento });
    } catch (e) {
      setEstado({ tipo: 'erro', mensagem: mensagemDeErro(e) });
    }
  };

  const d = estado?.tipo === 'ok' ? estado.dados : null;
  const qsp = d?.qsp != null ? `${String(d.qsp)}${d.unidade ? ` ${String(d.unidade).toLowerCase()}` : ''}` : null;
  const desconto = typeof d?.desconto === 'number' && d.desconto > 0 ? d.desconto : null;

  return (
    <div style={{ marginTop: '6px' }}>
      <button type="button" class="kt-botao kt-botao-secundario kt-botao-pequeno" onClick={alternar} aria-expanded={aberto}>
        {aberto ? 'Fechar detalhes' : 'Ver detalhes'}
      </button>
      {aberto && (
        <div style={{ marginTop: '8px' }}>
          {estado?.tipo === 'buscando' && <Carregando texto="Consultando o Concentra…" />}
          {estado?.tipo === 'erro' && <Aviso tipo="erro">{estado.mensagem}</Aviso>}
          {d && (
            <>
              <dl class="kt-dados">
                {CAMPOS_ORCAMENTO.filter(([k]) => d[k] != null && String(d[k]).trim()).map(([k, rotulo]) => (
                  <Fragment key={k}>
                    <dt>{rotulo}</dt>
                    <dd>{k.startsWith('data') || k.startsWith('dt_') ? dataBr(d[k]) : String(d[k])}</dd>
                  </Fragment>
                ))}
                {qsp && (
                  <>
                    <dt>QSP</dt>
                    <dd>{qsp}</dd>
                  </>
                )}
                {d.entrega_retirada != null && (
                  <>
                    <dt>Entrega</dt>
                    <dd>{Number(d.entrega_retirada) === 1 ? 'Entrega' : 'Retirada na loja'}</dd>
                  </>
                )}
                {typeof d.valor === 'number' && (
                  <>
                    <dt>Valor</dt>
                    <dd>{dinheiro(d.valor)}</dd>
                  </>
                )}
                {desconto != null && (
                  <>
                    <dt>Desconto</dt>
                    <dd>{dinheiro(desconto)}</dd>
                  </>
                )}
              </dl>
              {d.componentes?.length ? (
                <ul class="kt-itens" style={{ marginTop: '8px' }}>
                  {d.componentes.map((c, i) => (
                    <li key={i}>
                      {c.descricao} — {c.qtd} {c.unidade}
                      {c.controlado ? ' · CONTROLADO' : ''}
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Com `api`, cada orçamento ganha "Ver detalhes" (retorna_dados_completos_orcamento). */
export function ListaOrcamentos({ orcamentos, api }: { orcamentos: Orcamento[]; api?: Contexto['api'] }) {
  return (
    <ul class="kt-lista">
      {orcamentos.map((o) => (
        <li key={o.numero}>
          <div class="kt-linha-topo">
            <strong>
              nº {o.numero} · {o.tipo ?? '—'}
            </strong>
            <span>{dinheiro(o.valor)}</span>
          </div>
          {o.cliente && <div class="kt-muted">{o.cliente}{o.vendedor ? ` · ${o.vendedor}` : ''}</div>}
          {o.itens.length > 0 && (
            <ul class="kt-itens">
              {o.itens.slice(0, 8).map((i, n) => (
                <li key={n}>{i.texto}</li>
              ))}
            </ul>
          )}
          {api && <DetalhesOrcamento numero={o.numero} api={api} />}
        </li>
      ))}
    </ul>
  );
}

export function AbaCliente({ ctx, painel }: { ctx: Contexto; painel: Painel }) {
  const { cliente, escolherCliente, api, omni, chat, campoCliente } = ctx;
  const [nome, setNome] = useState('');
  const [busca, setBusca] = useState<{ estado: 'parado' | 'buscando' | 'ok' | 'erro'; clientes: Cliente[]; erro?: string }>({ estado: 'parado', clientes: [] });
  const [vinculando, setVinculando] = useState(false);
  const [vinculadoAgora, setVinculadoAgora] = useState<string | null>(null);

  const buscar = async (e?: Event) => {
    e?.preventDefault();
    if (nome.trim().length < 3) return;
    setBusca({ estado: 'buscando', clientes: [] });
    try {
      const r = await api<{ clientes: Cliente[] }>(`/v1/clientes?nome=${encodeURIComponent(nome.trim())}`);
      setBusca({ estado: 'ok', clientes: r.clientes });
    } catch (erro) {
      setBusca({ estado: 'erro', clientes: [], erro: mensagemDeErro(erro) });
    }
  };

  // Grava o código do cliente no campo extra do contato: os próximos atendimentos já abrem vinculados.
  const vincular = async (c: Cliente) => {
    escolherCliente(c);
    if (!campoCliente || !chat.contactId) return;
    setVinculando(true);
    try {
      await omni.contacts.update(chat.contactId, { extraFields: { [String(campoCliente)]: c.id } }, { silent: true });
      setVinculadoAgora(c.id);
      avisar('Cliente vinculado ao contato.');
    } catch {
      avisar('Não foi possível gravar o cliente no contato.', 'error');
    } finally {
      setVinculando(false);
    }
  };

  const vinculado = painel.vinculado || (cliente != null && vinculadoAgora === cliente.id);
  const outros = painel.clientes.filter((c) => c.id !== cliente?.id);
  const recentes = cliente && painel.clientes.length === 1 && cliente.id === painel.clientes[0].id ? painel.orcamentosRecentes : [];

  return (
    <>
      {cliente ? (
        <Secao
          icone="usuario"
          titulo={vinculado ? 'Cliente vinculado' : painel.clientes.some((c) => c.id === cliente.id) ? 'Cliente pelo telefone' : 'Cliente escolhido'}
          acoes={
            <button type="button" class="kt-botao kt-botao-fantasma kt-botao-pequeno" onClick={() => escolherCliente(null)}>
              Trocar
            </button>
          }
        >
          <CartaoCliente cliente={cliente} />
          {!vinculado && campoCliente && chat.contactId && (
            <div class="kt-linha-acoes" style={{ marginTop: '10px' }}>
              <button type="button" class="kt-botao kt-botao-secundario kt-botao-pequeno" disabled={vinculando} onClick={() => vincular(cliente)}>
                <Icone nome="link" tamanho={14} />
                Confirmar: é este cliente
              </button>
            </div>
          )}
        </Secao>
      ) : (
        painel.clientes.length === 0 && (
          <Aviso>Nenhum cliente do Concentra com o telefone deste atendimento. Busque pelo nome abaixo.</Aviso>
        )
      )}

      {!cliente && outros.length > 0 && (
        <Secao icone="usuarios" titulo="Clientes com este telefone" descricao="Escolha quem é o cliente deste atendimento.">
          <ul class="kt-lista">
            {outros.map((c) => (
              <li key={c.id} class="kt-clicavel" onClick={() => vincular(c)}>
                <div class="kt-linha-topo">
                  <strong>{c.nome}</strong>
                  <Icone nome="direita" />
                </div>
                <div class="kt-muted">{c.ultimaCompra ? `Última compra ${diaLongo(c.ultimaCompra)}` : 'Sem compra recente'}</div>
              </li>
            ))}
          </ul>
        </Secao>
      )}

      {recentes.length > 0 && (
        <Secao icone="historico" titulo="Orçamentos recentes" descricao="Últimos 11 dias no Concentra.">
          <ListaOrcamentos orcamentos={recentes} api={api} />
        </Secao>
      )}
      {painel.orcamentosErro && <Aviso tipo="erro">{painel.orcamentosErro}</Aviso>}

      <Secao icone="busca" titulo="Buscar cliente pelo nome">
        <form class="kt-busca" onSubmit={buscar}>
          <input value={nome} onInput={(e) => setNome((e.target as HTMLInputElement).value)} placeholder="Nome do cliente (mín. 3 letras)" />
          <button type="submit" class="kt-botao kt-botao-pequeno" disabled={nome.trim().length < 3 || busca.estado === 'buscando'}>
            Buscar
          </button>
        </form>
        {busca.estado === 'buscando' && <Carregando texto="Buscando no Concentra…" />}
        {busca.estado === 'erro' && <Aviso tipo="erro">{busca.erro}</Aviso>}
        {busca.estado === 'ok' && busca.clientes.length === 0 && (
          <Vazio icone="usuario" titulo="Ninguém com esse nome">
            Confira a grafia ou busque só pelo sobrenome.
          </Vazio>
        )}
        {busca.clientes.length > 0 && (
          <ul class="kt-lista">
            {busca.clientes.map((c) => (
              <li key={c.id} class={`kt-clicavel${cliente?.id === c.id ? ' kt-ativo' : ''}`} onClick={() => escolherCliente(c)}>
                <div class="kt-linha-topo">
                  <strong>{c.nome}</strong>
                  <Icone nome="direita" />
                </div>
                <div class="kt-muted">
                  {[c.telefones.map(telefone).join(' · '), c.ultimaCompra ? `última compra ${diaLongo(c.ultimaCompra)}` : null].filter(Boolean).join(' · ')}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Secao>
    </>
  );
}
