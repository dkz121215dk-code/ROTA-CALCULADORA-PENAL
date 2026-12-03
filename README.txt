ROTA DALLAS RP — CALCULADORA PENAL (RAILWAY)

ARQUIVOS PRONTOS PARA RAILWAY
Este projeto usa Node.js puro (sem dependências externas), com servidor HTTP integrado.
O Railway instala o Node, executa npm run build e inicia com npm start.

PUBLICAR PELO GITHUB
1. Extraia este ZIP no computador.
2. Crie um repositório novo no GitHub.
3. Envie TODOS os arquivos desta pasta para a raiz do repositório (index.html, server.js, package.json e railway.toml).
4. No Railway, clique em New Project > Deploy from GitHub Repo.
5. Autorize o GitHub, escolha o repositório e aguarde o deploy.
6. No serviço, abra Variables e crie DISCORD_WEBHOOK_URL com a URL completa do webhook do Discord.
7. Salve/aplique as alterações e aguarde o novo deploy.
8. Abra Settings > Networking > Generate Domain para criar o endereço público.

CONFIGURAÇÃO DO RAILWAY
- Build command: npm run build
- Start command: npm start
- Health check: /health
- Porta: usa automaticamente a variável PORT fornecida pelo Railway.
Essas opções já estão declaradas em railway.toml.

ENVIO AO DISCORD
- O navegador envia a ficha para /api/prison.
- O servidor envia a ficha e as evidências ao webhook, mantendo o segredo no backend.
- Configure DISCORD_WEBHOOK_URL somente em Variables no Railway.
- Não coloque o webhook no HTML, GitHub, prints ou mensagens.
- São aceitas até 4 imagens JPG, PNG, WEBP ou GIF, com limite combinado de 7 MB no servidor (o navegador limita a 4 MB).

TESTE
Após gerar o domínio, abra https://SEU-DOMINIO/health. Deve aparecer um JSON com ok:true.
Depois abra a página principal e faça um envio de teste.

EXECUÇÃO LOCAL (OPCIONAL)
Requer Node.js 20 ou superior. Configure DISCORD_WEBHOOK_URL no ambiente e execute:
  npm start

SEGURANÇA
Nunca envie o arquivo .env nem publique a URL real do webhook. Se o webhook vazar, gere outro no Discord.
