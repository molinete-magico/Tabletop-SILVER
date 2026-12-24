# Tabletop SILVER

Mesa Virtual privada para campanhas de RPG. A interface oferece mapas, grade, tokens, compartilhamento por link e sincronização entre navegadores.

## Permissões iguais

Não existe mestre, jogador ou dono de token. Um código compartilhado pelo grupo abre a biblioteca. Um link privado abre somente uma mesa e concede as mesmas permissões de edição dentro dela. Qualquer participante com acesso pode adicionar, mover, redimensionar ou remover tokens, renomear ou excluir a mesa e renovar ou revogar o link.

## Arquitetura

- Interface TypeScript sem framework, HTML/CSS e Canvas 2D.
- Vercel hospeda a interface estática e o proxy HTTP em `/api/*`.
- Supabase Postgres guarda mapas, tokens, sessões e eventos; Storage mantém imagens em buckets privados.
- A Edge Function `mesa-api` valida o código de acesso e os links de mesa. Movimentos finais usam RPCs SQL transacionais; Realtime distribui prévias de arraste e atualizações.

## Fonte e build

Os arquivos originais estão compactados em segmentos na pasta `source/`. `npm run extract` recompõe e extrai o projeto em `.mesa-source/`. Para trabalhar na implementação, entre nesse diretório. O build da Vercel extrai a fonte, compila TypeScript e publica `dist/`.

Requisitos: Node.js 22+ e npm.

```sh
npm run extract
cd .mesa-source
npm install
npm run typecheck
npm test
```

## Supabase

A migração `supabase/migrations/202612230001_mesa_virtual.sql` cria as tabelas privadas, funções transacionais e os buckets privados `mesa-assets` e `mesa-token-assets`. A Edge Function `mesa-api` valida suas próprias credenciais; ela é implantada com a verificação JWT do gateway desativada.

A Vercel precisa somente da variável `SUPABASE_URL`. Chaves administrativas são lidas no runtime gerenciado do Supabase e nunca devem ser copiadas para o Git ou para o navegador.

## Vercel

Build: `npm run build`; saída: `dist`; Node.js 22; região das Functions: `gru1` (São Paulo). Configure `SUPABASE_URL` em Production, Preview e Development. A proteção SSO e por senha deve permanecer desativada na produção para que convidados não precisem de uma conta Vercel.

## Limites

Mapas: PNG, JPEG, WebP ou GIF até 20 MB. Tokens: os mesmos formatos até 4 MB. Imagens são privadas e entregues por URLs assinadas temporárias. A disponibilidade depende das cotas e do ciclo de pausa do plano Free do Supabase.
