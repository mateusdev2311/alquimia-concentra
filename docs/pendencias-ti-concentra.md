# Pendências da API Concentra (para o TI da farmácia e a Concentra)

Levantadas em 28/10/2026, com consultas só de leitura à API `apiconc` da Alquimia.

## Para a Concentra

Atualizado em 02/12/2026 com as respostas do Marcelo ao e-mail do mesmo dia.

### Em aberto

0. **URGENTE (03/12/2026): três funções sumiram do servidor da Alquimia.** `listar_info_produtos_por_data`, `listar_info_clientes_por_ultima_compra` e `listar_info_prescritores_por_data` passaram a voltar "função ... inexistente, confira documentação da API!", logo depois da mudança que ativou a gravação do `gerar_orcamento`. Os nomes são os mesmos da documentação nova. Enquanto não voltarem, a cópia local de produtos, clientes e prescritores fica parada (a busca continua, com o que já foi copiado).
1. **Nome do campo do número na resposta do `gerar_orcamento`.** A Concentra disse que a resposta passa a trazer o número, mas não disse o campo. A integração aceita os nomes prováveis (`numero`, `orcamento`, `orc_num`...) e, se não achar, procura pelo valor como antes. O log avisa os campos da resposta quando o número não vem. Primeiro envio real feito em 03/12/2026 e chegou certo no Concentra; falta conferir no log se o número veio da resposta (`origemNumero: resposta`) ou da busca.
2. **Busca de orçamento por nome.** A busca continua em `listar_orcamento_por_numero` (campo `orcamento`). Os detalhes de um orçamento ("Ver detalhes" na extensão, 03/12/2026) usam `retorna_dados_completos_orcamento` com `orc_num`, seguindo o exemplo da documentação; conferir com uma resposta real. Falta saber se a busca pelo nome do cliente continua valendo.
3. **`buscar_cliente_por_telefone`.** Existe, mas não está na documentação. Precisamos dos parâmetros (formato do telefone: com DDD? com 55?) e de um exemplo de resposta. Pode substituir o índice próprio por telefone.
4. **`descricao_rotulo` na lista de produtos** (proposta da Concentra, 02/12/2026). A integração já grava o campo, usa na mensagem ao cliente e na busca de produtos, inclusive na leitura de receita pela IA (03/12/2026). Quando entra no ar? Preencher o campo altera a data de alteração do produto? Vem também no `listar_produtos_por_descricao`?
5. **Receitas de um cliente** (por id ou CPF). Hoje só por período (`retornar_dados_receitas_periodo`, até 10 dias).
6. **Convênios:** existe uma lista dos valores aceitos em `convenio`? Por decisão da farmácia, hoje ele vai sempre vazio.
7. **Orçamento sem prescritor** (17/12/2026). A farmácia pediu para gravar orçamento de receita cortada, sem o médico. A integração passou a mandar `prescritor` e `crm` em branco nesse caso, ou o prescritor padrão configurado em Admin › Tipos. O `gerar_orcamento` aceita os dois em branco? Se não, qual cadastro usar ("prescritor não informado")?
8. **"Erro de execução do ambiente harbour" num creme** (16/12/2026): fórmula com componente em % e excipiente CREME CR-2 (NAO IONICO), código 00050007. O tipo estava preenchido. Desde 17/12, a auditoria mostra o que foi enviado em cada recusa. Mandar esse resumo à Concentra no próximo caso. Perguntar se a base do creme vai como `excipiente` e em que unidade e quantidade.
9. **Erros chegam com HTTP 200** e dentro de uma lista (`[{"erro": "..."}]`). A documentação diz `{"erro": ...}`. Ok manter, mas é bom documentar.

### Resolvidos

- **O `gerar_orcamento` passa a gravar** (02/12/2026). Antes ele só calculava o preço; a Concentra habilitou o parâmetro que grava. Por isso os envios de 16/11, 30/11, 01/12 e 02/12 não aparecem. **A partir de agora todo envio cria um orçamento real no Concentra.** Não exige paciente cadastrado e não cadastra o paciente.
- **Número na resposta do `gerar_orcamento`:** passa a vir (ver item 1 acima).
- **A API não confere o código do componente.** O teste de 02/12 usou o código `876379`, que não existe (o certo para Sulfato de Glucosamina é `00000690`), e mesmo assim voltou preço. A integração só manda códigos escolhidos no cadastro do Concentra, mas fica o alerta para testes manuais.
- **`listar_formulas_F9_por_descricao`** continua disponível.
- **Código do excipiente:** depende do cadastro da farmácia e da prescrição. O atendente escolhe o excipiente no cadastro (cápsula não vale como excipiente).
- **`retornar_dados_receitas_periodo`:** o nome da função é esse (o exemplo da documentação está errado).
- **Tipo do produto acabado:** depende da farmácia. Tipos da Alquimia citados pela Concentra: "Produto Entrega" (28), "Prod.Convenio" (30), "Produto balcão" (31) e "Produto site" (46). Escolha com o Silvio (ver "Para a Alquimia").
- **Cadastro de cliente pela API:** não haverá. As APIs são só de consulta (o `gerar_orcamento` é a exceção).
- **Ambiente de homologação:** não existe. Testes vão para a base real da farmácia.
- **Tabela de códigos do campo `tipo`:** a função `retornar_tipos_receita` devolve código e nome de cada tipo. O admin busca os códigos em Admin › Tipos › "Buscar códigos no Concentra" (02/12/2026). Sem `tipo`, o `gerar_orcamento` volta "Erro de execução do ambiente harbour".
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
2. **Testes agora gravam de verdade.** Desde 02/12/2026 cada envio cria um orçamento no Concentra, e não existe base de teste. Combinar quem apaga os orçamentos de teste (paciente "TESTE KENTRO...") e usar sempre esse nome nos testes.
3. **Tipo do produto acabado:** o Silvio escolhe entre "Produto Entrega" (28), "Prod.Convenio" (30), "Produto balcão" (31) e "Produto site" (46). Depois, no admin, em Tipos, a linha de produto acabado recebe esse código.
4. **Nome do produto na mensagem ao cliente:** o Silvio reclamou que aparece a descrição interna do cadastro. A Concentra vai mandar o `descricao_rotulo`, e a integração passa a usá-lo quando vier preenchido.
