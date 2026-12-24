# Tabletop SILVER

Mesa Virtual privada para campanhas de RPG. A aplicação usa uma tela de mapa, grade, tokens, compartilhamento por link e sincronização entre navegadores.

## Permissões

Não existe mestre, jogador ou dono de token. Um único código compartilhado pelo grupo dá acesso à biblioteca. Um link privado abre apenas uma mesa e concede a todos os mesmos direitos de edição dentro dela. Qualquer participante com acesso pode adicionar, mover, redimensionar ou remover tokens, renomear ou excluir a mesa e girar/revogar seu link.

## Arquitetura

- Interface TypeScript sem framework, HTML/CSS e Canvas 2D.
- Vercel hospeda os arquivos estáticos. Um rewrite de `/api/*` encaminha as chamadas à Edge Function do Supabase, preservando cookies e cabeçalhos de compartilhamento.
- Supabase Postgres armazena mapas, tokens, sessões e eventos; Storage mantém imagens em buckets privados.
- A Edge Function `mesa-api` autentica o código do grupo e os links por mapa. Movimentos finais e mudanças de grade usam RPCs SQL transacionais; o Realtime distribui prévias de arraste e avisos de atualização.

## Fonte e build

Os arquivos-fonte estão compactados em oito segmentos binários sob `source/` para evitar duplicar código no repositório. `npm run extract` recompõe o arquivo e extrai o projeto original em `.mesa-source/`. O diretório extraído contém `src/`, `supabase/`, testes e a configuração da aplicação. `npm run build` extrai a fonte, instala a dependência de compilação e gera o diretório `dist/` que a Vercel publica.

Requisitos: Node.js 22+ e npm.

```sh
npm run extract
cd .mesa-source
npm install
npm run typecheck
npm test
```

## Supabase

A migração `supabase/migrations/202612230001_mesa_virtual.sql` cria tabelas privadas, funções transacionais e os buckets `mesa-assets` e `mesa-token-assets`. A migração `202612230002_map_grid_editing.sql` permite ajustar a grade de mapas existentes e reposicionar tokens dentro da mesma transação. A Edge Function `mesa-api` deve estar implantada com a verificação JWT do gateway desativada, pois valida suas próprias sessões e credenciais de link.

Não versionar códigos de acesso, cookies, chaves secretas ou arquivos `.env`. A função lê as chaves administrativas do ambiente gerenciado do Supabase.

## Vercel

Build `npm run build`, saída `dist`, Node.js 22 e região `gru1` (São Paulo). A URL pública do Supabase está declarada no rewrite em `vercel.json`; o frontend não precisa de variáveis de ambiente adicionais. A proteção SSO está limitada a previews, e a produção permanece acessível para convidados sem conta Vercel.

## Configurar a grade

Em uma mesa aberta, o menu de opções inclui **Configurar grade**. Ajuste o tamanho da célula e os alinhamentos horizontal/vertical com prévia antes de salvar. Os tokens mantêm seu tamanho em células e são realinhados automaticamente à nova grade. Uma configuração que não comporte algum token é recusada sem aplicar alterações parciais.

## Limites

Mapas: PNG, JPEG, WebP ou GIF até 20 MB. Tokens: os mesmos formatos até 4 MB. Imagens são privadas e entregues por URLs assinadas temporárias. A disponibilidade depende das cotas e do ciclo de pausa do plano Free do Supabase.
