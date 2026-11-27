# 🚌 Motorista da Ilha — MVP

Jogo educativo de lógica de programação por blocos para crianças de 8 a 10 anos.
A criança monta um programa com blocos e aperta **Executar** para ver o ônibus Ludovico
seguir as instruções ao pé da letra.

Este MVP segue a seção 13 do Documento de Design:

- **Níveis 1 (Aprendiz), 2 (Motorista) e 3 (Veterano)**, com 22 fases
- Blocos `seguir`, `virar_esquerda`, `virar_direita`, `parar_no_ponto`, `repetir(n)`, `esperar` e `se(condição)`
- **Nível 3 — Condição:** cada fase tem vários dias (Segunda, Terça…) com passageiros e semáforos diferentes;
  o mesmo programa precisa funcionar em todos, por isso o bloco `se` (tem passageiro aqui? / sinal vermelho à frente?)
- Arrastar blocos funciona com mouse e com o dedo (segure e arraste); no celular a barra de controles fica presa embaixo
- O último programa de cada fase fica salvo no navegador
- **Mapa em 3D** (Three.js, guardado em `public/vendor/three/`, licença MIT) com câmera fixa mostrando a ilha inteira;
  aparelhos sem WebGL usam o mapa 2D automaticamente (dá para forçar com `?2d` no endereço)
- A rua é dividida em **casas numeradas** (1, 2, 3… à frente do ônibus = quantos `seguir` até lá) e uma
  **prévia do caminho** aparece enquanto a criança monta o programa
- Visual de desenho animado: céu com nuvens, ônibus mascote com olhinhos e a lista de fases como trilha em ilhas
- Ônibus escolar: todos os passageiros são crianças e todo ponto de entrega é uma escola (prédio com sino e bandeira no 3D);
  na parada as crianças descem pela porta, caminham até a escola e dão tchau
- Modo de teste: `?liberar` no endereço abre todas as fases só naquele navegador; `?bloquear` volta ao normal
- Bloco em execução destacado, **passo a passo**, 3 velocidades e **dicas progressivas**
- **Estrelas** (missão / sem infrações / blocos ideais) e **passes de ônibus**
- **Garagem** com personalização gratuita (pele, cabelo, cadeira de rodas) e loja com itens ganhos jogando
- **Dona Graça** apresenta o tutorial e as missões por texto (sem narração por voz)
- Sem anúncios, sem compras com dinheiro real e sem dados pessoais (só apelido, salvo no próprio navegador)

## Arquitetura

```
api/
  index.py          API Flask (Python) — rotas /api/*
  _motor.py         Interpretador de blocos: simula o ônibus e calcula as estrelas
  _dados/
    fases/*.json    Uma fase por arquivo (criar fase nova = criar um JSON)
    niveis.json     Nome, região, curiosidade e itens exclusivos de cada nível
    loja.json       Itens de personalização
public/             Front-end em HTML, CSS e JavaScript puro
tests/              Testes do interpretador (garantem que toda fase tem solução 3 estrelas)
```

O front envia o programa para `POST /api/executar`. O Python executa os blocos e devolve
cada passo do ônibus, e o navegador anima esses passos.

| Rota | O que faz |
| --- | --- |
| `GET /api/fases` | Lista os níveis e as fases |
| `GET /api/fases/<id>` | Dados de uma fase (sem a solução) |
| `POST /api/executar` | `{fase, programa, dia?, previa?}` → passos, resultado e estrelas (fases com dias também devolvem `dias` e `dia_mostrado`; com `previa: true` volta só o caminho do dia pedido) |
| `GET /api/dica/<id>?n=1..3` | Dica progressiva (nunca a solução inteira) |
| `GET /api/loja` | Itens da garagem |

## Rodar no computador

```powershell
pip install -r requirements.txt
python api/index.py
```

Depois abra http://localhost:5000.

## Testes

```powershell
python -m unittest discover tests
```

## Criar uma fase nova

Copie um arquivo de `api/_dados/fases/`, mude o `id` e o mapa (`.` é rua, `#` é quarteirão) e
escreva a `solucao`. Os testes conferem se a solução funciona e ganha 3 estrelas.

Para uma fase com dias, adicione `"cenarios": [{"dia": "Segunda", "passageiros": [...]}, {"dia": "Terça", "semaforos": [...]}]`:
cada dia substitui os campos que trouxer. Infrações: furar o sinal, parar onde não tem ninguém e esperar com o sinal da frente verde.

## Deploy

Cada `git push` na branch `main` publica automaticamente na Vercel.
