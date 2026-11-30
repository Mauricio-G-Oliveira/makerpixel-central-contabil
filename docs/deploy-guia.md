# Guia de Deploy e Produção — Central Contábil v4.1.2 (MakerPixel)

Consulte o documento completo em [makerpixel-gestao-api/docs/deploy-guia.md](../../makerpixel-gestao-api/docs/deploy-guia.md) para detalhes de Render, Supabase, segredos e infraestrutura da API.

---

## Deploy do Frontend (Vercel ou Render Static)

### 1. Variáveis de Ambiente do Frontend
Configurar no painel da plataforma de hospedagem (Vercel / Render Static):
- **`VITE_API_URL`**: URL base da API REST (ex.: `https://central-contabil-api.onrender.com`).
- **`VITE_MODO_DEMO`**:
  - `false` no app de produção real (`app.makerpixeltech.com.br`).
  - `true` única e exclusivamente na demonstração pública do GitHub Pages.

> [!IMPORTANT]
> **API Backend no Render:**
> A API Java deve estar configurada obrigatoriamente com `SPRING_PROFILES_ACTIVE=prod` para desativar o fallback local e utilizar a Calculadora RTC real da Receita Federal. Consulte a tabela completa de variáveis em `makerpixel-gestao-api/docs/deploy-guia.md`.

### 2. Configuração de DNS (Registro.br / Cloudflare)
Para vincular o domínio `makerpixeltech.com.br`:
- **`makerpixeltech.com.br`** (Apex) e **`www.makerpixeltech.com.br`**:
  - Aponta para o site público / funil de vendas.
- **`app.makerpixeltech.com.br`**:
  - CNAME apontando para `cname.vercel-dns.com` (ou alias do Render).
  - Este é o endereço do painel autenticado da Central Contábil.

### 3. Roteamento SPA e PWA (vercel.json)
Para evitar erro 404 ao atualizar páginas em rotas como `/notasync`, `/reforma`, `/em-dia`:
```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```
