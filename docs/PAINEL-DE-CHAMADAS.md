# NexoClínica — Painel de Chamadas

## 1. Arquitetura
- Integrado ao mesmo monólito Next.js + PostgreSQL (sem Redis/Kafka).
- Atualização em tempo real via **Server-Sent Events (SSE)** (`/api/painel-chamadas/[slug]/stream`) com heartbeat a cada 15s e fallback de polling a cada 15s em caso de queda de rede.
- Banco de dados: `PainelChamadaConfig`, `ChamadaPaciente` (com índice único parcial `ChamadaPaciente_agendamento_ativa_uniq` impedindo check-in duplicado concorrente) e `ChamadaEvento` (histórico imutável).

## 2. Máquina de Estados da Chamada
- `AGUARDANDO` → `CHAMADO` | `AUSENTE` | `CANCELADO`
- `CHAMADO` / `RECHAMADO` → `RECHAMADO` | `EM_DESLOCAMENTO` | `ATENDIDO` | `AUSENTE` | `CANCELADO`
- `AUSENTE` → `RECHAMADO` | `CANCELADO`
- `ATENDIDO` e `CANCELADO` são estados finais.

## 3. Integração com Agenda e Atendimentos
- Check-in na fila atualiza `Agendamento` de `AGENDADO` para `CONFIRMADO`.
- `INICIAR_ATENDIMENTO` na fila move `Agendamento` para `EM_ATENDIMENTO` e encerra a chamada como `ATENDIDO`.
- Concluir, cancelar ou marcar falta em `PATCH /api/agendamentos/[id]` sincroniza automaticamente `ChamadaPaciente` e notifica o painel TV.

## 4. Privacidade, URL Pública e Áudio
- URL pública: `/painel-chamadas/<slugPublico>` (24 caracteres hex aleatórios, revogável em `Painel de Chamadas → Configuração TV`).
- Exibe **apenas** identificação parcial (`Primeiro Nome + Inicial.` ou `Senha`), sala de destino e horário — nunca CPF, telefone, nome completo, diagnóstico ou dados financeiros.
- Áudio via **Web Speech API** ativado por interação explícita do operador na TV (`Ativar áudio`), sem repetição em reconexões (deduplicação por `versaoAnuncio`) e com novo anúncio em rechamadas.

## 5. Permissões RBAC
- `GESTOR`: configura painéis, opera fila e consulta histórico.
- `RECEPCAO`: faz check-in, chama, rechama, marca ausência e cancela.
- `PROFISSIONAL`: visualiza e chama apenas pacientes vinculados a ele.
- `FINANCEIRO`: sem acesso.
