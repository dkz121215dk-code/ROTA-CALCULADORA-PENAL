const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;
const MAX_BODY = 10 * 1024 * 1024;

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ ok: true, service: "ROTA DALLAS RP" }));
  }

  if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return fs.createReadStream(path.join(__dirname, "index.html")).pipe(res);
  }

  if (req.method === "POST" && req.url === "/api/prison") {
    if (!WEBHOOK_URL || !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(WEBHOOK_URL)) {
      res.writeHead(500, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ error: "Configure DISCORD_WEBHOOK_URL no arquivo .env" }));
    }
    let raw = "", tooLarge = false;
    req.on("data", chunk => {
      raw += chunk;
      if (Buffer.byteLength(raw) > MAX_BODY) { tooLarge = true; res.writeHead(413, { "Content-Type": "application/json" }); res.end(JSON.stringify({error:"Envio muito grande. Reduza o tamanho das imagens (limite total de 7 MB)."})); req.destroy(); }
    });
    req.on("end", async () => {
      if (tooLarge) return;
      try {
        const p = JSON.parse(raw);
        const safe = v => String(v ?? "Não informado").slice(0, 900);
        const articles = Array.isArray(p.artigos) ? p.artigos : [];
        const articleText = articles.length
          ? articles.map(a => `• ${safe(a.title)} — ${Number(a.months)||0} meses — $${(Number(a.fine)||0).toLocaleString("en-US")}`).join("\n")
          : "Nenhum artigo";
        const images = Array.isArray(p.imagens) ? p.imagens.slice(0, 4) : [];
        const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
        let totalBytes = 0;
        const attachments = images.map((img, i) => {
          if (!allowedTypes.has(img.type)) throw new Error("Formato de imagem não permitido.");
          const buffer = Buffer.from(String(img.data || ""), "base64");
          totalBytes += buffer.length;
          if (!buffer.length || buffer.length > 7 * 1024 * 1024) throw new Error("Imagem inválida ou muito grande.");
          const ext = ({"image/jpeg":"jpg", "image/png":"png", "image/webp":"webp", "image/gif":"gif"})[img.type];
          return { id: i, name: `evidencia-${i+1}.${ext}`, buffer, type: img.type };
        });
        if (totalBytes > 7 * 1024 * 1024) throw new Error("As imagens ultrapassam o limite total de 7 MB.");
        const embed = {
          title: "🚔 FICHA PARA PRISÃO — ROTA DALLAS RP",
          color: 0x269bd8,
          fields: [
            { name: "Oficial responsável", value: safe(p.responsavel), inline: true },
            { name: "Data e hora", value: safe(p.data), inline: true },
            { name: "Oficiais envolvidos", value: safe((p.oficiais||[]).join(", ") || "Não informado") },
            { name: "Suspeitos", value: safe((p.suspeitos||[]).join(", ") || "Não informado") },
            { name: "Artigos aplicados", value: articleText.slice(0, 1024) },
            { name: "Pena final", value: `${Number(p.mesesFinais)||0} meses`, inline: true },
            { name: "Multa final", value: `$${(Number(p.multaFinal)||0).toLocaleString("en-US")}`, inline: true },
            { name: "Fiança", value: p.zeroBail ? "$0 (isenta)" : `$${(Number(p.fianca)||0).toLocaleString("en-US")}`, inline: true },
            { name: "Reduções", value: `Prisão: ${Number(p.reducaoTempo)||0}% • Multa: ${Number(p.reducaoMulta)||0}%` },
            { name: "Boletim relacionado", value: safe(p.boletim || "Não informado") },
            { name: "Descrição detalhada", value: safe(p.descricao || "Não informada") },
            { name: "Observações", value: safe(p.observacoes || "Nenhuma") }
          ],
          footer: { text: "ROTA DALLAS RP • Registro de roleplay" },
          timestamp: new Date().toISOString()
        };
        const embeds = [embed, ...attachments.map(a => ({ color: 0x269bd8, image: { url: `attachment://${a.name}` } }))];
        const form = new FormData();
        form.append("payload_json", JSON.stringify({ embeds, allowed_mentions: { parse: [] } }));
        for (const a of attachments) form.append(`files[${a.id}]`, new Blob([a.buffer], { type: a.type }), a.name);
        const discordResponse = await fetch(WEBHOOK_URL + (WEBHOOK_URL.includes("?") ? "&" : "?") + "wait=true", { method: "POST", body: form });
        if (!discordResponse.ok) {
          const detail = await discordResponse.text();
          throw new Error(`Discord retornou ${discordResponse.status}: ${detail.slice(0, 300)}`);
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message || "Não foi possível enviar" }));
      }
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Não encontrado");
});

server.listen(PORT, "0.0.0.0", () => console.log(`ROTA Dallas RP rodando na porta ${PORT}`));

process.on("SIGTERM", () => server.close(() => process.exit(0)));
process.on("SIGINT", () => server.close(() => process.exit(0)));
