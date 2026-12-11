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

## Por que fiz este projeto

Os apps de controle financeiro costumam pedir a senha do banco ou mandar o extrato para um servidor. Eu queria o contrário: importar o arquivo que todo banco já exporta (OFX ou CSV) e categorizar os gastos **sem que nada saia do computador**. O desafio técnico foi a categorização: as descrições de extrato são abreviadas e sujas ("COMPRA CARTAO DEB PADARIA STA LUZIA"), e o app precisava acertar a maior parte sozinho e aprender com as correções do usuário.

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

## Alternativas que descartei

| Alternativa | Por que não usei |
|---|---|
| Categorizar com um LLM por API | Exigiria chave paga e mandaria o extrato para fora, o oposto da proposta. Além disso, a resposta muda de uma vez para outra, e é difícil explicar por que uma compra caiu numa categoria. |
| Open Finance (conexão direta com o banco) | Exige cadastro como instituição autorizada e um servidor. O arquivo OFX ou CSV resolve sem nada disso. |
| Parser de XML para o OFX | O OFX 1.x é SGML, com tags sem fechamento: um parser de XML quebra. Escrevi um leitor próprio. |
| Biblioteca de gráficos (Recharts, Chart.js) | Para barras simples, HTML e CSS bastam, pesam menos e deixam o controle total sobre acessibilidade (teclado, tabela alternativa, cores testadas para daltonismo). |
| Só regras fixas | Não cobrem os estabelecimentos de cada pessoa. Por isso há uma camada que aprende com as correções. |

## Problemas que enfrentei e como resolvi

- **A limpeza do nome do estabelecimento cortava palavras ao meio.** A expressão regular que remove prefixos como "COMPRA CARTAO DE" também casava com o "DE" de "DEBITO", e sobrava "BITO" no nome. Resolvi exigindo um espaço depois do "DE" (lookahead `DE(?= )`) e cobrindo o caso com teste.
- **Uma correção não valia para a mesma loja em outros meses.** O Naive Bayes precisa de vários exemplos para ganhar confiança, mas, para quem usa, é óbvio que corrigir a categoria de uma churrascaria uma vez deveria valer para todas as compras nela. Criei uma memória exata por estabelecimento, que tem prioridade sobre o classificador estatístico e não aparece mais na lista de "palpites para revisar".
- **A sugestão de regra não batia com nada.** Ao corrigir "ESPETINHO DO TONHO", o app sugeria a regra "ESPETINHO TONHO", pulando a palavra curta "DO", e a regra não encontrava nenhuma transação. Passei a sugerir sempre um **trecho contínuo** do início da descrição.
- **O pagamento da fatura do cartão contava o gasto duas vezes.** As compras já aparecem na fatura importada, e o pagamento da fatura na conta corrente somava de novo. Pagamento de fatura, aplicação e resgate passaram a ser **transferências**, que não entram nos gastos.
- **Regras pegando palavras erradas.** "CAFE" pegava "NESCAFE", e "BAR" pegava "BARBEARIA". As regras passaram a casar só no início de palavra, e o padrão mais longo vence.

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

## Próximos passos

- Ler extrato em PDF no navegador, para bancos que não exportam OFX.
- Medir o acerto da categorização automática com um conjunto de transações rotuladas, para comparar mudanças nas regras e no classificador.
- Metas de economia com projeção para os próximos meses.

---

Feito por **Expedito Farias de Melo** · [Portfólio](https://expeditoz.github.io/portfolio/) · [LinkedIn](https://www.linkedin.com/in/expedito-farias-de-melo-259b55342/)

Desenvolvido com apoio do Claude Code como par de programação.

Licença MIT.
