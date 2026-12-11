# 📊 Extrato Claro — para onde vai o seu dinheiro

**Importe o extrato do banco (OFX ou CSV) e veja seus gastos categorizados automaticamente.**
Mostra gastos por categoria, evolução mês a mês, assinaturas e contas fixas, e acompanha o orçamento. Cada correção que você faz ensina o app.
**Tudo roda no navegador:** o extrato não é enviado para nenhum servidor.

👉 **Demo:** https://expeditoz.github.io/financas/ (clique em *Testar com extratos de exemplo*)

![Testes e deploy](https://github.com/ExpeditoZ/financas/actions/workflows/deploy.yml/badge.svg)

![Painel com gastos por categoria, entradas e saídas dos últimos 6 meses, orçamento e gastos recorrentes](docs/painel.png)

| Corrigir categoria e criar regra | Celular |
|---|---|
| ![Janela de correção de categoria com sugestão de regra](docs/corrigir-categoria.png) | ![Painel no celular](docs/painel-celular.png) |

---

## O que ele faz

- **Lê extratos de vários bancos**: OFX (o formato que quase todo banco exporta) e CSV de Nubank, Inter e planilhas em geral. Descobre sozinho o separador, a linha de cabeçalho, as colunas e o formato de data e valor (`1.234,56`, `-1234.56`, `R$ -12,00`, `(45,90)`, `45,90 D`, colunas separadas de débito e crédito…).
- **Não duplica**: reimportar o mesmo arquivo, ou um extrato que se sobrepõe ao anterior, ignora o que já existe.
- **Categoriza sozinho**, nesta ordem:
  1. suas regras (“sempre que aparecer *PET SHOP*, é *Compras*”);
  2. o que você já corrigiu antes para o mesmo estabelecimento;
  3. 94 regras prontas para o comércio brasileiro (iFood, Uber, postos, farmácias, Enel, Netflix…);
  4. um **classificador Naive Bayes escrito do zero**, treinado com as suas correções, que sugere a categoria de estabelecimentos nunca vistos e mostra a confiança;
  5. se nada servir, marca como “palpite” para você revisar.
- **Painel do mês**: entradas, saídas, saldo, comparação com o mês anterior, gastos por categoria, entradas × saídas dos últimos 6 meses e onde você mais gastou.
- **Gastos recorrentes**: detecta assinaturas e contas fixas (mesmo estabelecimento, valor parecido, 3 meses ou mais) e soma quanto elas custam por mês.
- **Orçamento** por categoria, com aviso de “perto do limite” e “estourou”.
- **Não conta duas vezes**: pagamento da fatura do cartão, transferência para a poupança e aplicações ficam fora dos totais.
- **Exporta** as transações categorizadas em CSV (abre direto no Excel, com acentos).

## Decisões técnicas

| Decisão | Por quê |
|---|---|
| **Processamento 100% local** (IndexedDB com Dexie) | Extrato bancário é dado sensível. Sem servidor, nada sai do computador e o custo de hospedagem é zero. |
| **Parsers próprios de OFX e CSV** | O OFX 1.x é SGML (tags sem fechamento), então não dá para usar um parser de XML. O CSV tem leitor com suporte a aspas e detecção de separador e cabeçalho, porque cada banco exporta de um jeito. |
| **Id estável por transação** (hash FNV-1a de data + valor + descrição, ou o `FITID` do OFX) | É o que permite reimportar sem duplicar. Duas compras iguais no mesmo dia recebem ids diferentes. |
| **Naive Bayes do zero** | Um classificador pequeno, explicável e rápido, sem baixar modelo. Treina só com exemplos confiáveis (correções e regras), nunca com os próprios palpites, para não reforçar erros. |
| **Regras por início de palavra** | “CAFE” pega “CAFETERIA” mas não “NESCAFE”; “BAR ” com espaço exige a palavra inteira (não pega “BARBEARIA”). O padrão mais longo vence. |
| **Correção manual nunca é sobrescrita** | Ao criar ou apagar regras, só as categorias automáticas são recalculadas. |
| **Dinheiro em centavos (inteiros)** | Evita erros de ponto flutuante. |
| **Gráficos em HTML/CSS, sem biblioteca** | Cores validadas para daltonismo, tooltip ao passar o mouse (e com o teclado), tabela alternativa ao gráfico e tema escuro. |
| **Regras de negócio puras** (`src/domain`) | Leitura dos arquivos, classificação e resumos são funções sem React, fáceis de testar. |

## Testes

- **55 testes unitários e de banco** (Vitest + `fake-indexeddb`): valores e datas em vários formatos, limpeza da descrição, OFX, CSV de bancos diferentes, ids estáveis, regras, Naive Bayes, resumos do mês, orçamento, recorrentes, reimportação sem duplicar, correção com regra, apagar regra e exportação.
- **5 cenários de ponta a ponta** (Playwright), rodando em **desktop e celular** (10 execuções) sobre o build de produção: primeira visita com os exemplos, importação e reimportação, arquivo inválido, correção com regra (e desfazer), orçamento estourado e exportação de CSV.

O GitHub Actions roda tudo a cada push e só publica no GitHub Pages se todos os testes passarem.

## Tecnologias

React 19 · TypeScript · Vite · Dexie (IndexedDB) · Vitest · Playwright · GitHub Actions · GitHub Pages

## Rodando localmente

```bash
npm install
npm run dev          # http://localhost:5173/financas/
npm test             # testes unitários e de banco
npx playwright install chromium
npm run test:e2e     # testes de ponta a ponta (faz o build e sobe o preview sozinho)
node scripts/gerar-exemplos.mjs   # recria os extratos fictícios de public/exemplos
```

## Estrutura

```
src/
  domain/            regras de negócio puras (sem React)
    parse.ts         valores, datas, limpeza da descrição e hash
    ofx.ts           leitor de OFX
    csv.ts           leitor de CSV (aspas, separador, cabeçalho, débito/crédito)
    importer.ts      detecta o formato e gera ids estáveis
    categories.ts    categorias e regras prontas
    classifier.ts    regras + Naive Bayes
    insights.ts      resumo do mês, série histórica, recorrentes, orçamento
  data/db.ts         banco local (Dexie): importar, corrigir, regras, orçamento, exportar
  components/        gráficos
  pages/             Painel, Transações, Importar, Ajustes
public/exemplos/     extratos fictícios (OFX e CSV)
e2e/                 testes Playwright
```

## Limitações conhecidas

- Os dados ficam no navegador em que foram importados (não sincroniza entre aparelhos).
- PDF de extrato não é suportado: use OFX ou CSV, que todo banco oferece.
- Os extratos de exemplo são fictícios e foram gerados por script.

---

Feito por **Expedito Farias de Melo** · [Portfólio](https://expeditoz.github.io/portfolio/) · [LinkedIn](https://www.linkedin.com/in/expedito-farias-de-melo-259b55342/)

Desenvolvido com apoio do Claude Code como par de programação.

Licença MIT.
