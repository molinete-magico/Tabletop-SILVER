# Tabletop SILVER

Mesa Virtual privada para campanhas de RPG. A aplicação usa uma tela de mapa, grade, tokens, compartilhamento por link e sincronização entre navegadores.

## Permissões

Não existe mestre, jogador ou dono de token. Um único código compartilhado pelo grupo dá acesso à biblioteca. Um link privado abre apenas uma mesa e concede a todos os mesmos direitos de edição dentro dela. Qualquer participante com acesso pode adicionar, mover, redimensionar ou remover tokens, renomear ou excluir a mesa e girar/revogar seu link.

## Arquitetura

- Interface TypeScript sem framework, HTML/CSS e Canvas 2D.
- Vercel hospeda os arquivos estáticos e o proxy HTTP em `/api/*`.
- Supabase Postgres armazena mapas, tokens, sessões e eventos; Storage mantém imagens em buckets privados.
- A Edge Function `mesa-api` autentica o código do grupo e os links por mapa. Movimentos finais usam RPCs SQL transacionais. Durante o arraste, a posição é calculada e renderizada localmente; ao soltar, um único broadcast antecipa a posição para os outros participantes enquanto a gravação acontece. Após a confirmação, outro broadcast leve leva as coordenadas e a versão persistidas, sem exigir uma leitura HTTP adicional para atualizar o token.

## Fonte e build

Os arquivos-fonte estão compactados em segmentos binários sob `source/` para evitar duplicar código no repositório. `npm run extract` recompõe o arquivo e extrai o projeto original em `.mesa-source/`; o módulo `source/realtime.ts` substitui a implementação de Realtime arquivada, e `source/realtime-contract.test.mjs` adiciona um teste de regressão ao projeto extraído. O diretório extraído contém `src/`, `supabase/`, testes e a configuração da aplicação. `npm run build` extrai a fonte, compila o TypeScript e gera o diretório `dist/` que a Vercel publica.

Requisitos: Node.js 22+ e npm.

```sh
npm run extract
cd .mesa-source
npm install
npm run typecheck
npm test
```

## Supabase

O projeto Supabase ligado à aplicação usa a região `us-east-2` (Ohio). A migração `supabase/migrations/202612230001_mesa_virtual.sql` cria tabelas privadas, funções de transação e os buckets `mesa-assets` e `mesa-token-assets`. A Edge Function `mesa-api` deve estar implantada como função com verificação JWT do gateway desativada, pois ela valida suas próprias sessões e credenciais de link.

Não versionar códigos de acesso, cookies, chaves secretas ou arquivos `.env`. A função lê as chaves administrativas do ambiente gerenciado do Supabase. A Vercel precisa apenas da variável `SUPABASE_URL` para encaminhar chamadas ao backend.

## Vercel

Configuração esperada: build `npm run build`, saída `dist`, Node.js 22 e região `gru1` (São Paulo). Defina `SUPABASE_URL` em Production, Preview e Development. A proteção SSO/password do deployment de produção precisa permanecer desativada para que convidados sem conta Vercel possam entrar pelo código compartilhado da Mesa.

## Configurar a grade

Em uma mesa aberta, o menu de opções inclui **Configurar grade**. Ajuste o tamanho da célula e os alinhamentos horizontal/vertical com prévia antes de salvar. Os tokens acompanham a nova grade automaticamente.

## Limites

Mapas: PNG, JPEG, WebP ou GIF até 20 MB. Tokens: os mesmos formatos até 4 MB. Imagens são privadas e entregues por URLs assinadas temporárias. A disponibilidade depende das cotas e do ciclo de pausa do plano Free do Supabase.
