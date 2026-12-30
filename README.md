# JB Process & Tech Consultoria

> Site institucional da **JB Process & Tech Consultoria** — consultoria e treinamentos em Lean, 5S, Kaizen e Lean Six Sigma, aliados a tecnologia própria para transformar processos industriais.

🌐 **Site ao vivo:** [jbprocesstech.com.br](https://jbprocesstech.com.br)

---

## 📋 Sobre o Projeto

Site institucional desenvolvido em **HTML, CSS e JavaScript puro**, hospedado via **GitHub Pages**. O objetivo é apresentar os serviços, aplicativos e diferenciais da JB Process & Tech de forma profissional e moderna.

---

## 🚀 Tecnologias Utilizadas

- **HTML5** — estrutura semântica
- **CSS3** — variáveis, grid, flexbox, animações
- **JavaScript** — interações e renderização dinâmica
- **Google Fonts** — Syne (títulos) + DM Sans (corpo)
- **GitHub Pages** — hospedagem estática gratuita

---

## 📁 Estrutura do Repositório

```
jbprocess-site/
├── index.html                 # Página principal do site
├── calculadora-oee/           # Calculadora gratuita de OEE + custo das perdas
├── diagnostico-5s/            # Diagnóstico gratuito de maturidade 5S
├── tests/                     # Testes unitários dos motores de OEE e 5S
├── .nojekyll                  # Desabilita o processamento Jekyll do GitHub Pages
└── README.md                  # Este arquivo
```

---

## 🖥️ Seções do Site

| Seção | Descrição |
|---|---|
| **Hero** | Apresentação principal com chamada e estatísticas |
| **Aplicativos** | Planner e Lean Analysis Platform |
| **Consultoria** | Serviços: 5S, Kaizen, Lean Manufacturing, Lean Six Sigma |
| **Sobre Nós** | Missão, Visão e Valores da empresa |
| **Por que a JB** | Diferenciais e dashboard de KPIs |
| **Conteúdo** | Artigos e guias sobre metodologias Lean |
| **Contato** | E-mail, telefone e WhatsApp |
| **Calculadora OEE** | Ferramenta gratuita em `/calculadora-oee/` para OEE e custo das perdas |
| **Diagnóstico 5S** | Ferramenta gratuita em `/diagnostico-5s/` para maturidade 5S |

---

## 📱 Aplicativos

- 🗓️ **Planner** — [planner.ind.br](https://planner.ind.br)
- 📊 **Lean Analysis Platform** — [lean.ind.br](https://lean.ind.br)

---

## 📞 Contato

| Canal | Informação |
|---|---|
| 📧 E-mail | contato@jbprocesstech.com.br |
| 📞 Telefone | (18) 99632-8579 |
| 📞 Telefone | (18) 99818-9206 |
| 💬 WhatsApp | [wa.me/5518996328579](https://wa.me/5518996328579) |
| 💬 WhatsApp | [wa.me/5518998189206](https://wa.me/5518998189206) |

---

## 🧮 Calculadora de OEE

A página [`/calculadora-oee/`](https://jbprocesstech.com.br/calculadora-oee/) calcula Disponibilidade, Performance, Qualidade, OEE e o custo estimado das perdas. O motor fica em `calculadora-oee/oee-engine.js`.

A página [`/diagnostico-5s/`](https://jbprocesstech.com.br/diagnostico-5s/) avalia a maturidade 5S com 25 perguntas, pontuação por senso, radar e 3 ações prioritárias. O motor fica em `diagnostico-5s/five-s-engine.js`.

```bash
npm test
npm run lint
npm run build
```

## 🔧 Como Atualizar o Site

1. Faça as alterações desejadas no arquivo `index.html`
2. Acesse o repositório no GitHub
3. Clique em **Add file → Upload files**
4. Faça o upload do `index.html` atualizado
5. Clique em **Commit changes**
6. Aguarde **1–2 minutos** — o site atualiza automaticamente

---

## ⚙️ Configuração do GitHub Pages

O site é servido diretamente pela branch `main` via GitHub Pages.

---

## 📄 Licença

© 2026 JB Process & Tech Consultoria. Todos os direitos reservados.
