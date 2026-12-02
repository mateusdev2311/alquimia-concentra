# Pendências da API Concentra (para o TI da farmácia e a Concentra)

Levantadas em 28/10/2026, com consultas só de leitura à API `apiconc` da Alquimia.

## Para a Concentra

Atualizado em 02/12/2026 com a nova documentação (`DOCUMENTACAO_API_VERSAO_BASE`).

### Em aberto

1. **O `gerar_orcamento` grava o orçamento no Concentra?** Ele devolve o valor sem erro, mas os envios de 16/11, 30/11 e 01/12/2026 (R$ 302, 568, 257, 385 e 51) não aparecem na listagem nem no sistema. Grava ou só calcula o preço? Se grava, exige paciente já cadastrado? A nova documentação diz só "gera orçamento de fórmula pelo processamento interno".
2. **`gerar_orcamento` devolve o número do orçamento criado?** Pela documentação, não. Hoje a integração procura o orçamento mais novo do paciente com o mesmo valor. Pedimos que o número venha na resposta. Agora existe `retorna_dados_completos_orcamento` (por `orc_num`), mas ela precisa do número.
3. **`listar_orcamento_por_numero` mudou na documentação:** agora recebe `data_inicial`, `data_final` (AAAAMMDD) e `em_aberto`, e não fala mais do campo `orcamento` (busca por número ou nome), que a integração usa e que funciona hoje. Ele continua? Antes disso, um orçamento de 10 dias atrás (presente na listagem geral) deu "não encontrado" pelo número, e a busca por nome deixava de fora orçamentos que estão na listagem.
4. **`listar_formulas_F9_por_descricao` saiu do índice da nova documentação.** A aba de fórmulas da extensão usa essa função. Ela continua?
5. **Produto acabado no `gerar_orcamento`:** qual `tipo` usar ("Produto balcão"? "Produto Entrega"?) e como informar a quantidade. Hoje ele vai como uma fórmula de um componente: `qsp` = quantidade, componente com o código do produto, `dosagem` = quantidade e unidade `UN`.
6. **Excipiente no `gerar_orcamento`:** o suporte explicou (01/12/2026) que cápsula no `excipiente` quebra o cálculo ("Erro de execução do ambiente harbour"). A integração agora não deixa escolher cápsula como excipiente. A nova documentação corrigiu o nome no exemplo ("EXCIPIENTE P/ CAPSULAS"), mas manteve o código `09010033`, que no exemplo de receita da versão anterior era "CAPS.1 BRANCA/BRANCA". Qual é o código certo do excipiente?
7. **Receitas de um cliente** (por id ou CPF), para o atendente achar a receita sem saber o número. A nova `retornar_dados_receitas_periodo` lista receitas por período (até 10 dias), não por cliente. O exemplo dela usa `"funcao": "retorna_dados_completos_receita"` com `dt_ini`/`dt_fim`: qual nome vale?
8. **Busca de cliente por telefone ou CPF.** Continua só por nome. A integração montou um índice próprio por telefone a partir de `listar_info_clientes_por_ultima_compra`.
9. **Função para cadastrar cliente** (ex.: `cadastrar_cliente`), separada do `gerar_orcamento`. A API continua só lendo clientes. Pedido de 30/11/2026: receber nome, telefone, CPF, nascimento, e-mail e endereço; devolver o código do cliente criado; e, se o CPF ou o telefone já existir, devolver o cadastro existente em vez de duplicar.
10. **Convênios:** existe uma lista dos valores aceitos em `convenio`? Por decisão da farmácia, hoje ele vai sempre vazio.
11. **Ambiente de homologação:** existe, ou é possível ter um cliente de teste que não entra em relatório?
12. **Erros chegam com HTTP 200** e dentro de uma lista (`[{"erro": "..."}]`). A documentação diz `{"erro": ...}`. Ok manter, mas é bom documentar.

### Resolvidos

- **Tabela de códigos do campo `tipo`:** a nova função `retornar_tipos_receita` devolve código e nome de cada tipo. O admin busca os códigos em Admin › Tipos › "Buscar códigos no Concentra" (02/12/2026). Na prática o `tipo` é obrigatório: sem ele o `gerar_orcamento` volta "Erro de execução do ambiente harbour".
- **`"TUDO"` em `listar_orcamento_por_numero`:** a nova documentação não fala mais de "TUDO". O campo vazio continua listando os últimos 11 dias.

## Para o TI da farmácia

0. **URGENTE: liberar o servidor do Doca (IP 169.58.192.233) na porta 3000.** Em 28/10/2026, a partir do Doca, o DNS resolve (`alquimiabraganca.duckdns.org` → 177.189.75.241), mas a conexão TCP na porta 3000 não responde em 8 s. Da rede de um dos técnicos, a mesma porta abre em 33 ms. Conferir:
   - o redirecionamento da porta 3000 no modem (alguns modens só redirecionam para certas origens ou bloqueiam IPs de fora do Brasil);
   - a regra do Firewall do Windows no servidor 192.168.1.250 (o escopo de "Endereço IP remoto" deve ser Qualquer, ou incluir 169.58.192.233);
   - antivírus ou firewall de terceiros no servidor.

   Depois, teste em Admin › Conexão e cadastro › Testar conexão: o passo "Porta 3000" precisa ficar verde.
1. **A porta 3000 está aberta para a internet, em HTTP sem criptografia.** A chave da API trafega sem proteção entre o Doca e a farmácia. Por decisão da Alquimia (28/10/2026), a porta **não** será restringida por IP. Se um dia quiserem proteger sem mexer no firewall, a saída é um túnel (Cloudflare Tunnel, Tailscale ou VPN) até o servidor `192.168.1.250`.
2. **Servidor desligado = integração parada.** O cartão do atendente avisa "sistema da farmácia fora do ar", e o admin mostra desde quando. A busca de produto e o cliente já identificado continuam funcionando, pela cópia local.
3. **DuckDNS:** confirmar que o atualizador do IP dinâmico roda no próprio servidor (ou no modem) e volta sozinho depois de uma queda de energia.

## Para a Alquimia (confirmar)

1. ~~Rio Preto ou Bragança?~~ **Resolvido (29/10/2026):** é uma loja só, em Bragança Paulista (resposta do Silvio). A mensagem de boas-vindas da URA da Kentro ainda fala em "entrega gratuita em Rio Preto", traz o Instagram `farmaciaalquimiarp` e usa o horário 8h–18h / sábado 8h–12h. O certo é 8h30–18h / sábado 8h30–13h. Corrigir a URA.
2. Quem apaga no Concentra o orçamento de teste "TESTE KENTRO".
