# Changelog — Central Contábil

Todas as modificações e melhorias relevantes da plataforma são registradas neste documento.

---

## [4.1.4] - 2026-12-01

### 📚 Central Contábil v4.1.4: Central de Ajuda (FAQ), Assistente Offline BM25 & Segurança no Login

#### Fase 1 & 2 — Página Ajuda e 37 Perguntas sem Jargão
- **Rota `/ajuda` e Menu Lateral:** Acessível para todos os usuários autenticados com ícone de interrogação.
- **Conteúdo Estruturado (`src/lib/ajuda/faq.js`):** 37 perguntas e respostas em linguagem simples em 8 categorias (*Primeiros passos*, *Certificado e segurança*, *NotaSync (NFC-e)*, *Erros e avisos*, *Auditor IBS/CBS*, *Em Dia*, *Conta, usuários e LGPD*, *Planos e suporte*), sem promessas absolutas.
- **Contato e Planos Dinâmicos:** Limites lidos diretamente de `PLANOS_PADRAO` e contato de WhatsApp lido de `CONFIG.suporte`.

#### Fase 3 & 3B — Ajuda Contextual & "Pergunte do seu jeito" (BM25 Offline)
- **Botão `?` nos Cabeçalhos:** NotaSync, Auditor IBS/CBS, Em Dia e Usuários abrem a Ajuda filtrada diretamente para a categoria da tela.
- **Links "Como resolver" (`/ajuda#id`):** Presentes em avisos e cartões de vínculo pendente no SAT (`cStat 8002`), limites de consultas (`656`/`657`/`110`/`429`) e certificados vencidos/inválidos (`280`/`281`/`284`).
- **Assistente Offline (`src/lib/ajuda/assistente.js`):** Ranking BM25 (`k1=1,2`, `b=0,75`, pesos `pergunta ×3`, `palavras ×2`, `resposta ×1`), raiz simples em português, sinônimos contábeis, distância de edição (`<=1` para erros de digitação) e cartões *"Resposta mais provável"* + *"Outras parecidas"*.

#### Fase 4 — Checklist "Primeiros passos" no Início
- **Ativação Guiada para Admins:** Acompanha 4 etapas (*Certificado enviado*, *Empresas importadas*, *Primeira busca concluída*, *Equipe cadastrada*) pelo estado real, some ao concluir tudo e oferece opção *"Mostrar de novo"* na Ajuda.

#### Segurança no Login
- **Validação Estrita de Senha:** Remoção do aceite irrestrito de qualquer senha no modo demonstração/offline (validação por hash SHA-256) e exigência explícita de `VITE_API_URL` em produção.

---

## [4.1.2] - 2026-11-30

### 🚀 Central Contábil v4.1.2: Ajustes Finais Pré-Deploy, Login Real e Transparência

#### Fase 1 — Login Real via API REST
- **Autenticação Real com JWT:** Chamada a `POST /api/auth/login` com e-mail e senha quando `CONFIG.modoDemo === false`, armazenando token JWT e dados do usuário retornado.
- **Perfil e Módulos da API:** Permissões e módulos liberados obtidos dinamicamente da API em vez de lista fixa em memória.
- **Tratamento de Erros:** Exibição de "E-mail ou senha incorretos." para HTTP 401 e "Não consegui falar com o servidor." em falhas de conexão.
- **Validação de Sessão (`/api/auth/me`):** Validação periódica do token; redirecionamento imediato para `#/login` e limpeza de sessão ao expirar ou retornar 401.
- **Interceptors no `apiClient.mjs`:** Envio automático de `Authorization: Bearer <token>` em todas as requisições autenticadas.
- **Compatibilidade:** Modo de demonstração (`VITE_MODO_DEMO=true`) 100% preservado para navegação sem backend.
- **Suíte de Testes:** 5 novos testes automatizados cobrindo login real, erros 401, falta de conexão, token expirado e login em modo demo (totalizando 102 testes passando).

#### Fase 3 — Textos Honestos e Sem Promessas Exageradas
- **Calculadora da Receita Federal:** Atualização de textos para deixar explícito o uso da "calculadora da Receita Federal (serviço público em piloto)" conforme a LC 214/2025, removendo termos como "calculadora oficial".
- **DANFSe via WASM:** Ajuste de "DANFSe 100% no Navegador" para "DANFSe no Navegador via WASM".
- **Remoção de Badges e Termos:** Remoção do badge "v4.0 Produção" no módulo Em Dia e revisão geral de promessas de "oficial" ou "100%" em todo o front.

#### Fase 4 — Documentação e Status do Produto
- **Status da Integração SIEG:** Atualizado para "Em preparação" em alinhamento com a homologação técnica.
- **Links Relativos:** Remoção de links absolutos `file:///` na documentação em favor de links relativos navegáveis no GitHub.

---

## [4.1.1] - 2026-11-26

### 🛡️ Central Contábil v4.1.1: Correções Pré-Deploy & Publicação Demo GitHub Pages

#### Integração SIEG Transparente e Honesta
- **Badge e Status Honesto:** Status visual explícito *"Em preparação (Aguardando documentação oficial)"* sem mensagens enganosas de conexão bem-sucedida.
- **Armazenamento Seguro:** Salvamento no cofre criptografado com status `EM_PREPARACAO` até a liberação das especificações oficiais da API da SIEG.

#### Limpeza e Publicação da Demonstração (GitHub Pages)
- **Eliminação de Build Antigo:** Remoção de arquivos compilados legados da pasta `docs/` (`assets/`, `index.html`, `manifest.webmanifest`, `sw.js`), mantendo a integridade de guias e manuais de implantação.
- **Purga de Cache PWA:** Atualização do Service Worker para limpar agressivamente caches desatualizados e sincronizar versões na primeira ativação.
- **Automação CI/CD GitHub Actions:** Criação do workflow `.github/workflows/deploy-demo.yml` para compilar e publicar automaticamente com `VITE_MODO_DEMO=true` a cada push na `main`.
- **Padronização e Neutralidade de Dados:** Substituição de nomes de cidades de teste por nomenclaturas estaduais e regionais em seeds, testes e páginas públicas.

---

## [4.1.0] - 2026-11-25

### 🚀 Central Contábil v4.1: Auditoria Contínua & Integração SIEG

#### Área "Auditoria Contínua" no Módulo Reforma
- **Painel do Mês com Semáforo Inteligente:** Visão consolidada por empresa com semáforo visual baseado em limites unificados (`CONFIG_SEMAFORO`):
  - 🟢 **Verde:** todos os itens auditados e em conformidade fiscal (0 divergências).
  - 🟡 **Amarelo:** poucas divergências leves (1 a 5 itens).
  - 🔴 **Vermelho:** divergências elevadas (> 5 itens) ou notas sem grupo IBS/CBS emitidas no ERP.
  - ⚪ **Cinza:** sem notas ou pendências no mês.
- **Resumo "Desde ontem":** Indicador em tempo real de notas novas conferidas nas últimas 24h e novas divergências detectadas.
- **Drill-down com 1 Clique:** Ao clicar na linha da empresa, transição imediata para a conferência detalhada de itens com comparativo lado a lado, memória de cálculo e exportação CSV.
- **Gatilhos sob Demanda:** Botões *"Conferir pendentes agora"* e *"Reconferir o mês"* com confirmação de usuário.

#### Integração SIEG (NF-e 55 & CT-e 57)
- **Gestão Segura de Chave de API:** Configuração da credencial da SIEG criptografada diretamente no cofre AES-256-GCM do escritório.
- **Exibição Mascarada:** A chave de API nunca é exposta em texto puro (exibindo apenas os últimos 4 caracteres).
- **Testes e Troca:** Botão *"Testar Conexão"* e gestão simplificada da integração.
- **Suporte Total ao Modo Demonstração:** Operação 100% autônoma e offline em ambiente de teste com dados representativos.

---

## [4.0.0] - 2026-11-24

### 🚀 Central Contábil v4: Produto Enxuto, Conexão à API, Em Dia Reescrito e Pronto para Piloto

#### Produto Enxuto & Arquitetura Limpa
- **Descontinuação de Módulos Legados:** Remoção completa de módulos obsoletos (Controle de Horas, ISS municipal, ICMS estadual, Conciliação legada, Integração de planilhas, Contábil/Encerramento/Fechamento/Lucros, Dep. Cadastro e pasta `src/legado`).
- **Foco no Core Value:** O produto passa a ser composto estritamente pelos pilares: **NotaSync** (coleta SEF/SC), **Reforma Tributária** (auditor IBS/CBS LC 214/2025), **DANFSe** (emissão WASM local), **XML → Excel Universal**, **Em Dia** (gestão de rotinas) e **Admin MakerPixel**.

#### Integração Total Front-End ↔ API (`apiClient.mjs`)
- **Cliente HTTP Centralizado:** Tratamento unificado de tokens JWT, renovação de sessão, tratamento amigável de limites de plano (HTTP 402/403) e intervalo regulamentar da SEFAZ (HTTP 429).
- **Cofre Seguro de Certificados A1:** Upload direto multipart para cofre criptografado com chave mestra AES-256-GCM. Eliminação de qualquer dado sensível do navegador ou localStorage.
- **Download em Streaming:** Obtenção de pacotes ZIP com XMLs do mês e planilhas XLSX diretamente da API.
- **Admin MakerPixel Integrado:** Gestão de testes gratuitos, conversão de contratos, prorrogação e suspensão em tempo real.

#### Módulo Em Dia (Reescrito do Zero)
- **Gestão Diária de Obrigações:** Novo motor de geração de tarefas mensais por competência, totalmente idempotente (execuções repetidas não duplicam registros).
- **Tarefas Automáticas Cruzadas:** Criação inteligente de tarefas preventivas:
  - *Vincular contador no SAT* (quando detectado erro 8002 no NotaSync);
  - *Renovar Certificado Digital A1* (quando a validade estiver a menos de 30 dias);
  - *Revisar divergências IBS/CBS* (quando houver divergências no lote auditado).
- **Vistas Operacionais:** *Minhas Tarefas*, *Mês por Empresa*, *Painel do Mês* com métricas gráficas, *Diário da Empresa* (linha do tempo) e *Modelos de Tarefa* customizáveis.

#### Privacidade & Conformidade LGPD
- **Portabilidade (Art. 18):** Botão para exportação instantânea de todo o acervo de dados do escritório em arquivo ZIP contendo JSONs estruturados.
- **Direito ao Esquecimento (Art. 17):** Procedimento de exclusão definitiva com dupla validação do CNPJ cadastrado, realizando expurgo atômico de certificados, XMLs, empresas e tarefas.

#### Deploy & Piloto
- **Documentação de Deploy:** Guia detalhado em `docs/deploy-guia.md` com Render Blueprint (`render.yaml`), Vercel/DNS e Supabase.
- **Roteiro do Piloto:** Script de validação de 6 passos de ponta a ponta em `docs/roteiro-piloto.md`.

---

## [3.0.0] - 2026-11-23

### 🚀 Lançamento Oficial da Central Contábil v3 (MakerPixel Tech)

#### Módulo Fiscal & Reforma Tributária (LC 214/2025)
- **Auditor IBS/CBS em Lote**: Conferência detalhada item a item de documentos fiscais contra as regras oficiais da LC 214/2025 e NT 2025.002.
- **Motor Calculadora RTC**: Integração desacoplada com a calculadora de referência da Receita Federal como microsserviço privado em container Docker.
- **Classificação Inteligente**: Separação em 5 status de auditoria (`OK`, `DIVERGENCIA_VALOR`, `ENQUADRAMENTO_INVALIDO`, `SEM_GRUPO_IBSCBS`, `ERRO_CALCULO`).
- **Modal Comparativo Lado a Lado**: Visualização clara entre o tributo destacado na nota fiscal e o cálculo oficial esperado pela legislação, com fundamentação legal e memória de cálculo.
- **Exportação de Divergências**: Relatório formatado em Excel/CSV para orientação e saneamento de cadastro tributário junto aos clientes.

#### Motor de Busca Automatizada NotaSync
- **Sincronizador SEF/SC & DF-e Nacional**: Download contínuo de NFC-e (65), NF-e (55) e CT-e (57) sem necessidade de mensalidades a intermediadores externos.
- **Cofre Seguro de Certificados A1**: Criptografia em repouso AES-256-GCM com Envelope Encryption, chave mestra em camadas e mascaramento de dados sensíveis.
- **Diagnóstico Técnico Traduzido**: Tradução amigável de status da Fazenda com foco no erro SEF/SC 8002 (*Contabilista não vinculado no SAT*).
- **Exportação e Backup**: Geração de arquivos ZIP com os XMLs do mês estruturados e download rápido em planilha.

#### Gerador de DANFSe (WASM no Navegador)
- **Zero Telemetria**: Emissão e renderização do Documento Auxiliar da NFS-e padrão nacional 100% no navegador do usuário via WebAssembly.
- **Privacidade Absoluta**: O arquivo XML não trafega nem é armazenado em servidores externos durante a geração do PDF.
- **Exportação em Lote**: Pré-visualização com zoom e download avulso em PDF ou empacotado em ZIP.

#### Utilitários & Painel Unificado
- **Conversor XML → Excel Universal**: Transformação de lotes de notas fiscais em planilhas XLSX estruturadas em duas abas separadas: *Notas Fiscais* e *Itens dos Produtos e Serviços*.
- **Início Unificado Executivo**: Painel consolidado com métricas de notas sincronizadas, alertas de validade de certificados e auditoria de tributos.
- **Site Público & Funil de Vendas**: Apresentação institucional vinculada ao domínio oficial `makerpixeltech.com.br`, planos flexíveis e solicitação de teste gratuito por 7 dias via WhatsApp.

---
*MakerPixel Tech — Inovação e Automação Contábil*
