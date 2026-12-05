
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;
const MAX_BODY = 10 * 1024 * 1024;

const RED = 0xC6283D;
const RED_DARK = 0x8F172A;

const server = http.createServer(async (req, res) => {

  // RESPOSTA PADRÃO
  const json = (status, data) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8"
    });
    res.end(JSON.stringify(data));
  };

  // VERIFICAÇÃO DO SERVIDOR
  if (req.method === "GET" && req.url === "/health") {
    return json(200, {
      ok: true,
      service: "ROTA DALLAS RP"
    });
  }

  // PÁGINA PRINCIPAL
  if (
    req.method === "GET" &&
    (req.url === "/" || req.url === "/index.html")
  ) {
    const file = path.join(__dirname, "index.html");

    if (!fs.existsSync(file)) {
      res.writeHead(404);
      return res.end("index.html não encontrado");
    }

    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8"
    });

    return fs.createReadStream(file).pipe(res);
  }

  // ENVIO DA FICHA
  if (req.method === "POST" && req.url === "/api/prison") {

    if (
      !WEBHOOK_URL ||
      !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(WEBHOOK_URL)
    ) {
      return json(500, {
        error: "Configure DISCORD_WEBHOOK_URL nas variáveis do Railway."
      });
    }

    let raw = "";
    let tooLarge = false;

    req.on("data", chunk => {
      raw += chunk;

      if (Buffer.byteLength(raw) > MAX_BODY) {
        tooLarge = true;

        if (!res.headersSent) {
          json(413, {
            error: "Envio muito grande. Reduza o tamanho das imagens."
          });
        }

        req.destroy();
      }
    });

    req.on("end", async () => {
      if (tooLarge) return;

      try {

        const p = JSON.parse(raw);

        // FUNÇÕES AUXILIARES
        const safe = (value, fallback = "Não informado", max = 1024) => {
          const text = String(value ?? "").trim() || fallback;
          return text.slice(0, max);
        };

        const number = value => {
          const n = Number(value);
          return Number.isFinite(n) ? Math.max(0, n) : 0;
        };

        const money = value => {
          return "$" + number(value).toLocaleString("en-US", {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
          });
        };

        const list = value => {
          return Array.isArray(value)
            ? value.map(v => String(v).trim()).filter(Boolean)
            : [];
        };

        const formatDate = value => {
          if (!value) return "Não informado";

          const date = new Date(value);

          if (Number.isNaN(date.getTime())) {
            return safe(value);
          }

          return date.toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo",
            dateStyle: "short",
            timeStyle: "short"
          });
        };

        // DADOS DA OCORRÊNCIA
        const responsavel = safe(p.responsavel);
        const data = formatDate(p.data);

        const oficiais = list(p.oficiais);
        const suspeitos = list(p.suspeitos);

        const articles = Array.isArray(p.artigos)
          ? p.artigos.slice(0, 50)
          : [];

        const meses = number(p.mesesFinais);
        const multa = number(p.multaFinal);
        const fianca = p.zeroBail ? 0 : number(p.fianca);

        const reducaoTempo = number(p.reducaoTempo);
        const reducaoMulta = number(p.reducaoMulta);

        // ARTIGOS
        const articleText = articles.length
          ? articles.map(a => {
              return `• **${safe(a.title, "Artigo", 150)}**\n` +
                `⛓️ ${number(a.months)} meses  •  💰 ${money(a.fine)}`;
            }).join("\n\n")
          : "Nenhum artigo registrado.";

        // DIVISÃO DOS ARTIGOS PARA NÃO ULTRAPASSAR O LIMITE DO DISCORD
        const articleChunks = [];
        let currentChunk = "";

        for (const article of articleText.split("\n\n")) {
          const addition = currentChunk
            ? "\n\n" + article
            : article;

          if ((currentChunk + addition).length > 1000) {
            if (currentChunk) articleChunks.push(currentChunk);
            currentChunk = article.slice(0, 1000);
          } else {
            currentChunk += addition;
          }
        }

        if (currentChunk) articleChunks.push(currentChunk);

        // EVIDÊNCIAS
        const images = Array.isArray(p.imagens)
          ? p.imagens.slice(0, 4)
          : [];

        const allowedTypes = new Set([
          "image/jpeg",
          "image/png",
          "image/webp",
          "image/gif"
        ]);

        let totalBytes = 0;

        const attachments = images.map((img, i) => {

          if (!allowedTypes.has(img.type)) {
            throw new Error("Formato de imagem não permitido.");
          }

          const buffer = Buffer.from(
            String(img.data || ""),
            "base64"
          );

          totalBytes += buffer.length;

          if (
            !buffer.length ||
            buffer.length > 7 * 1024 * 1024
          ) {
            throw new Error("Imagem inválida ou muito grande.");
          }

          const ext = {
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/webp": "webp",
            "image/gif": "gif"
          }[img.type];

          return {
            id: i,
            name: `evidencia-${i + 1}.${ext}`,
            buffer,
            type: img.type
          };
        });

        if (totalBytes > 7 * 1024 * 1024) {
          throw new Error(
            "As imagens ultrapassam o limite total de 7 MB."
          );
        }

        // CAMPOS DO EMBED
        const fields = [

          {
            name: "👮・OFICIAL RESPONSÁVEL",
            value: `**${responsavel}**`,
            inline: true
          },

          {
            name: "📅・DATA E HORA",
            value: data,
            inline: true
          },

          {
            name: "🛡️・OFICIAIS ENVOLVIDOS",
            value: oficiais.length
              ? oficiais.map(x => `• ${x}`).join("\n").slice(0, 1024)
              : "Nenhum oficial informado.",
            inline: false
          },

          {
            name: "🚨・SUSPEITOS",
            value: suspeitos.length
              ? suspeitos.map(x => `• ${x}`).join("\n").slice(0, 1024)
              : "Nenhum suspeito informado.",
            inline: false
          },

          {
            name: "⚖️・ARTIGOS APLICADOS",
            value: articleChunks[0] || "Nenhum artigo registrado.",
            inline: false
          }

        ];

        // ARTIGOS ADICIONAIS, SE NECESSÁRIO
        articleChunks.slice(1, 10).forEach((chunk, i) => {
          fields.push({
            name: `📑・ARTIGOS APLICADOS (${i + 2})`,
            value: chunk,
            inline: false
          });
        });

        // RESULTADO DA PRISÃO
        fields.push(
          {
            name: "⛓️・PENA FINAL",
            value: `**${meses.toLocaleString("pt-BR")} meses**`,
            inline: true
          },
          {
            name: "💰・MULTA FINAL",
            value: `**${money(multa)}**`,
            inline: true
          },
          {
            name: "🤝・FIANÇA",
            value: p.zeroBail
              ? "**$0 — ISENTA**"
              : `**${money(fianca)}**`,
            inline: true
          },
          {
            name: "📉・REDUÇÕES APLICADAS",
            value:
              `⛓️ Prisão: **${reducaoTempo}%**\n` +
              `💵 Multa: **${reducaoMulta}%**`,
            inline: false
          },
          {
            name: "📋・BOLETIM RELACIONADO",
            value: safe(p.boletim, "Não informado"),
            inline: false
          },
          {
            name: "📝・DESCRIÇÃO DETALHADA",
            value: safe(p.descricao, "Nenhuma descrição informada."),
            inline: false
          },
          {
            name: "📌・OBSERVAÇÕES",
            value: safe(p.observacoes, "Nenhuma observação."),
            inline: false
          }
        );

        // EMBED PRINCIPAL
        const embed = {
          author: {
            name: "ROTA DALLAS RP  |  DEPARTAMENTO DE OPERAÇÕES"
          },

          title: "🚔 REGISTRO OFICIAL DE PRISÃO",

          description:
            "```ansi\n" +
            "\u001b[1;31mROTA DALLAS RP — SISTEMA PENAL\u001b[0m\n" +
            "```" +
            "📁 **Ficha de ocorrência registrada com sucesso.**\n" +
            "━━━━━━━━━━━━━━━━━━━━━━━━━━━━",

          color: RED,

          fields,

          footer: {
            text: "ROTA DALLAS RP • Sistema de Registro de Roleplay"
          },

          timestamp: new Date().toISOString()
        };

        // EMBEDS DAS EVIDÊNCIAS
        const embeds = [
          embed,
          ...attachments.map((a, i) => ({
            title: `📸 EVIDÊNCIA ${i + 1}`,
            color: RED_DARK,
            image: {
              url: `attachment://${a.name}`
            },
            footer: {
              text: "ROTA DALLAS RP • Anexo da ocorrência"
            }
          }))
        ];

        // ENVIO AO DISCORD
        const form = new FormData();

        form.append(
          "payload_json",
          JSON.stringify({
            embeds,
            allowed_mentions: {
              parse: []
            }
          })
        );

        for (const a of attachments) {
          form.append(
            `files[${a.id}]`,
            new Blob([a.buffer], {
              type: a.type
            }),
            a.name
          );
        }

        const discordResponse = await fetch(
          WEBHOOK_URL +
          (WEBHOOK_URL.includes("?") ? "&" : "?") +
          "wait=true",
          {
            method: "POST",
            body: form
          }
        );

        if (!discordResponse.ok) {
          const detail = await discordResponse.text();

          throw new Error(
            `Discord retornou ${discordResponse.status}: ${detail.slice(0, 300)}`
          );
        }

        return json(200, {
          ok: true,
          message: "Ficha enviada ao Discord com sucesso."
        });

      } catch (err) {

        console.error("Erro ao enviar ficha:", err);

        return json(400, {
          error: err.message || "Não foi possível enviar a ficha."
        });
      }
    });

    return;
  }

  // ROTA NÃO ENCONTRADA
  res.writeHead(404, {
    "Content-Type": "text/plain; charset=utf-8"
  });

  res.end("Não encontrado");
});

// INICIALIZAÇÃO
server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `🚔 ROTA DALLAS RP rodando na porta ${PORT}`
  );
});

// ENCERRAMENTO
process.on("SIGTERM", () => {
  server.close(() => process.exit(0));
});

process.on("SIGINT", () => {
  server.close(() => process.exit(0));
});
