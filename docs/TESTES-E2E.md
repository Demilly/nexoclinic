# NexoClínica — Testes de Integração, Segurança, Concorrência e E2E

> Este projeto não utiliza testes unitários conforme diretriz operacional. Toda validação é executada em nível de integração HTTP/PostgreSQL, concorrência real e E2E Playwright em navegador.

## 1. Suíte de Integração, Segurança e Concorrência
Executa validações reais contra `next start` + PostgreSQL 16 (isolamento cross-tenant, RBAC, A-01/A-02/A-03, CSRF, rate limit, CSV Formula Injection, concorrência em pacotes/estoque/agenda/check-in, bloqueio fiscal sem credencial e webhook HMAC):
```bash
node scripts/validar-seguranca-e-concorrencia.mjs
```

## 2. Suíte E2E e Responsividade (Playwright)
Executa fluxos completos no navegador Chromium nos viewports `375px`, `390px`, `768px`, `1440px` e `1920x1080` (Painel de TV), verificando login, navegação, pacientes, agenda, prontuário sob demanda, painel de chamadas em tempo real e ausência de overflow horizontal:
```bash
npx playwright test
```
Os screenshots e relatórios são gerados em `test-results/` (não versionados no Git).
