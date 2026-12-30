# Missões 🎯 — agente diário

PWA estilo GTA: painel do dia (missões, próxima missão com navegação, clima,
resumo financeiro), missões da agenda + manuais com $/XP e ⭐ de procurado,
mapa estilo GTA VI com navegação interna e aba **Agente** pra mandar comandos
pro Muse e receber as respostas dentro do app.

## Como ligar
1. Apps Script: cole `backend/Code.gs` inteiro, troque `TROQUE_PELA_SENHA`, implante
   como App da Web (executar como você, acesso "Qualquer pessoa") e copie a URL /exec.
   **Ao atualizar o script, reimplante como nova versão mantendo a mesma URL.**
2. No app: Config → Configurar → cole URL e a mesma senha → Salvar e sincronizar.
3. Ícone: suba o PNG como `image.png` na raiz do repo (o iPhone renomeia assim mesmo).

## Fila do agente (como o Muse conversa com o app)
- App → `acao:'comando'` grava na aba **Fila** (`id|data|texto|status=pendente`)
  e na aba **Conversa** (`id|data|autor=Sidney|texto`) da planilha "Missões — dados".
- O Muse lê a Fila direto na planilha, executa o comando e responde gravando
  na aba Conversa com `autor='Muse'` (direto na planilha ou via
  `acao:'responder'` com `{id, texto}`, que também marca a Fila como `respondido`).
- App → `acao:'conversa'` lê as últimas 100 mensagens; a aba Agente atualiza ao
  abrir e a cada 60s com o app aberto. Não é tempo real: é fila, leva minutos.
- Resumo financeiro do painel Hoje vem de `estado.financeiro`
  (`{faltaPagar, sobra, totalMes, atualizadoEm}`), gravado pelo Muse no estado.

Repo público só com código: nenhuma senha, URL ou dado pessoal aqui.
