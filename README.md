# SidOS — sistema operacional pessoal do Sidney

Não é um app de missões com abas: é o **sistema operacional da vida do Sidney**.
Cada área da vida é um módulo, os módulos trocam dados entre si, automações
geram tarefas sozinhas e o Muse trabalha nos bastidores como agente.

## Conceito

```
                    ┌─────────────────────────────┐
                    │           HOJE              │  HUD do dia: saudação,
                    │  anel do dia · streak ·     │  clima, próximo compromisso
                    │  atenções · próxima missão  │  e avisos de todos os módulos
                    └──────────────┬──────────────┘
        ┌──────────┬──────────┬────┴─────┬──────────┬──────────┐
     Finanças   Agenda     Fernanda   Ravena     Carro    Trabalho
        │          │           │         │          │          │
        └──────────┴─────┬─────┴─────────┴──────────┴──────────┘
                    Metas · Projetos
                         │
                    Agente Muse  ←→  fila na planilha (comandos/respostas)
                         │
              Apps Script (backend) → Google Calendar + planilha
```

- **Hoje** é a tela inicial do sistema: relógio, clima, anel de progresso do
  dia, streak de missões, seção "Agora" (próximo compromisso com contagem
  regressiva), **atenções** agregadas de todos os módulos (leasing vencendo,
  salário caindo, seguro da Ravena, atrasadas ⭐, meta batida) e atalhos.
- **Vida** reúne os módulos: Finanças (resumo do ciclo + link pro app
  Finanças), Agenda/Missões, Fernanda, Ravena, Carro, Trabalho (Scania),
  Metas/Poupanças e Projetos. Todo card pode **pedir algo ao Muse** ou
  **virar missão** — os módulos não são ilhas.
- **Automações locais**: vencimentos conhecidos viram missões do sistema
  sozinhos (selo ⚙️ SidOS): leasing do Kamiq dia 1, salário (dia 22, com
  regra sábado→21/domingo→23), seguro trimestral da Ravena (dez/mar/jun/set)
  e selos da bitiba. Concluir rende $/XP e alimenta o streak.
- **Mapa**: mapa escuro estilo GTA VI (Leonida), setinha do jogador,
  navegação interna com rota e voz; Waze/Google Maps como ícones discretos.
- **Agente**: conversa com o Muse por fila — comando grava na planilha, o
  Muse executa (lança gasto, cria lembrete, responde) e a resposta volta
  pro app. Não é tempo real: leva minutos.
- **Gamificação** (herança GTA): $/XP/nível, ⭐ de procurado por atrasadas,
  tela "MISSÃO CONCLUÍDA", streak de dias.

## Arquitetura (na linguagem de automação)

- **GitHub Pages** = IHM (frontend público, só código, nenhum dado pessoal)
- **Apps Script** = PLC (roda na conta Google do Sidney, protegido por senha;
  lê o Calendar, guarda estado/fila/conversa na planilha)
- **Planilha** = historian (estado, Fila, Conversa)
- **Celular** = onde ficam URL + senha (nunca no GitHub nem na nuvem)
- **Muse** = operador nos bastidores: lê a fila, executa, alimenta o
  resumo financeiro e as atenções

A chave de dados no aparelho continua `missoes-v1` (nome antigo) pra troca
de nome pra SidOS não apagar nada. Repo/URL também seguem os mesmos.

## Como ligar

1. Apps Script: cole `backend/Code.gs` inteiro, troque `TROQUE_PELA_SENHA`,
   implante como App da Web (executar como você, acesso "Qualquer pessoa")
   e copie a URL /exec. **Ao atualizar, reimplante como nova versão na
   mesma URL.**
2. No app: Config → Configurar → cole URL e a mesma senha → Salvar.
3. Ícone: suba o PNG como `image.png` na raiz do repo.

## Fila do agente

- App → `acao:'comando'` grava nas abas **Fila** e **Conversa** da planilha
  "Missões — dados".
- Muse lê a Fila, executa e responde na Conversa (`autor='Muse'`, direto
  na planilha ou via `acao:'responder'`).
- App → `acao:'conversa'` lê as últimas 100 mensagens (ao abrir a aba e a
  cada 60s com o app aberto).
- **Finanças conectado (v10)**: status financeiro real, direto do app
  Finanças. Na Config do SidOS ele cola o ID da planilha
  "Finanças — compras Apple Pay" (guardado só no aparelho; aceita a URL
  inteira). Ao sincronizar e ao abrir o Hoje, o app chama
  `acao:'financeiro'`; o script abre a planilha (mesma conta Google),
  lê a aba Estado (A2 JSON) e calcula no servidor com as mesmas regras
  do Finanças: ciclo pelo salário (22/sáb→21/dom→23), total do mês =
  fixas devidas SEK + faturas SEK + transferência Fernanda (Nubank/BRL
  fora), fatura estimada quando a digitada está zerada, falta pagar,
  sobra = salário − total, próximas contas não pagas com vencimento.
  Somente leitura na planilha do Finanças. Cards Hoje/Vida/Fernanda
  mostram falta pagar, sobra, total, próximas contas e a hora da
  atualização. Sem ID configurado, o card orienta onde pegar.

Repo público só com código: nenhuma senha, URL ou dado pessoal aqui.
