# Lift Tracker

**Português** | [English](README.en.md)

Aplicativo de treino de academia com servidor próprio. Registra carga, série e
repetição sem internet, mostra ao lado o que foi feito na última vez e guarda o
histórico no servidor quando há rede.

<p align="center">
  <img src="app/assets/tela-treinos.webp" width="30%" alt="Tela inicial com os treinos salvos">
  <img src="app/assets/tela-carga.webp" width="30%" alt="Tela de carga, com a barra montada, o peso e as séries do dia">
  <img src="app/assets/tela-evolucao.webp" width="30%" alt="Tela de evolução, com o gráfico da carga por sessão">
</p>

## O problema

Registrar carga, série e repetição durante o treino, e ver o que foi feito
naquele exercício na sessão anterior. A academia tem sinal ruim, então o
aplicativo não pode depender de rede para registrar nada. E o histórico precisa
sobreviver à troca ou à perda do aparelho, que é o que justifica existir um
servidor.

## O que faz

- **Treino:** você monta os seus treinos, com exercícios, séries e repetições, e eles
  ficam salvos na tela inicial. O catálogo tem 46 exercícios em SQLite, 41 deles com
  desenho, com busca e filtro por grupo muscular, e aceita exercício próprio e foto.
- **Carga:** peso, repetições e séries, com o desenho da barra, do halter ou da
  máquina montado com o peso escolhido.
- **Evolução:** a maior carga de cada sessão, em gráfico.
- **Sincronização:** envia e recebe sozinha. Celular novo recupera treinos e
  histórico; o que foi excluído continua excluído.

## Arquitetura

| Onde | O que é | Papel |
|---|---|---|
| `app/` | Expo, React Native, TypeScript, expo-sqlite | O SQLite do aparelho é a fonte da verdade. Toda linha nasce com UUID local e `synced_at` nulo, que significa pendente |
| `api/` | Java 21, Spring Boot 3.5, JdbcClient, Flyway | Recebe o lote em uma transação, pai antes de filho, e devolve o que mudou desde o cursor do aparelho |
| `docker-compose.yml` | PostgreSQL 17 | Cópia do histórico, com a sequência que ordena as mudanças |

| Rota | O que faz |
|---|---|
| `POST /api/sync` | Grava o lote inteiro ou nada. Reenviar não duplica |
| `GET /api/changes?since=<cursor>` | Devolve toda linha alterada depois do cursor, inclusive as excluídas. Com `since=0`, restaura um celular novo |

## Como rodar

**Banco:**

```bash
docker compose up -d db
docker compose exec db psql -U lifttracker -d postgres -c 'create database lifttracker_test'
```

**API:**

```bash
cd api
export SYNC_TOKEN=um-token-longo-e-aleatorio
export SYNC_USER_ID=usuario-local
./mvnw spring-boot:run
```

O Flyway aplica as migrations na subida. `SYNC_TOKEN` e `SYNC_USER_ID` não têm
valor padrão: sem eles a API se recusa a subir, em vez de subir destravada.

O `SYNC_USER_ID` é o dono de tudo que esta instância grava. Ele não precisa ser
igual ao do aplicativo: o lote não leva `user_id`, e cada lado usa o seu. Trocar o
valor em um banco já usado faz a API recusar os lotes, com o motivo no log.

**Aplicativo:**

```bash
cd app
cp .env.example .env     # preencha com o IP do seu Mac na rede e o mesmo token
npx expo start           # leia o QR code com o Expo Go
```

Sem o `.env`, o aplicativo funciona igual e a sincronização fica desligada.

**Versão web, para desenvolver:** `npx expo start --web`. Ela sai de outra origem,
então a API precisa liberá-la: `export CORS_ALLOWED_ORIGINS=http://localhost:8081`.
Por padrão nenhuma origem é aceita.

**Testes:**

```bash
cd api && ./mvnw test     # precisa do container do Postgres de pé
cd app && npx vitest run
```

Os testes da API usam o banco `lifttracker_test`, nunca o principal. Os do
aplicativo rodam o mesmo texto de SQL que vai para o aparelho, usando o SQLite
embutido do Node.

## Decisões de arquitetura

### Por que existe um servidor Java

A pergunta justa é por que não falar direto com o PostgREST do Supabase, que
viria de graça com o banco gerenciado.

Porque o motor de sincronização precisa atribuir a sequência do servidor a cada
linha aceita, aplicar o lote inteiro em uma transação, na ordem pai antes de
filho, e tratar exclusão lógica. É orquestração, e o PostgREST não orquestra: ele
expõe tabela. O lote que chega de um aparelho novo traz exercício, rotina,
sessão e série juntos, e metade aplicada é pior que nada aplicado.

### Por que o cursor é sequência do servidor, e não timestamp

Cada linha aceita recebe um número de uma sequência monotônica do Postgres. O
aparelho guarda "vi até o 4312" e pede o que veio depois.

A primeira versão deste desenho ordenava por `updated_at` do cliente. Com cursor
de timestamp, uma transação que comita depois carregando hora anterior ao cursor
do cliente nunca mais é vista, e o dado se perde sem erro nenhum. Relógio de
aparelho não participa da decisão em momento nenhum. O `updated_at` existe, mas
é informativo.

### Por que os lotes entram em fila

O número da sequência sai no `INSERT`, não no commit. Com dois lotes ao mesmo
tempo, um poderia gravar números menores e terminar depois: quem lesse no meio
guardaria o cursor maior e nunca veria as linhas do outro. Antes do primeiro
número, a transação pega uma trava por usuário (`pg_advisory_xact_lock`), e a
ordem da sequência passa a ser a ordem do commit. Há um teste com dois lotes
concorrentes de verdade.

### Por que o servidor tem identidade

O cursor só faz sentido no banco que o emitiu. Num servidor recriado a sequência
recomeça do 1, e um aparelho pedindo "depois do 4312" não receberia nada, sem
erro. Cada banco cria um `server_id` uma vez; quando ele muda, o aparelho zera o
cursor e reenvia tudo.

Restaurar um backup antigo do Postgres mantém o `server_id`, e os aparelhos não
percebem que o servidor voltou no tempo. Depois de restaurar, troque o id à mão:
`update sync_meta set server_id = gen_random_uuid()`.

### Por que o id é UUID gerado no aparelho

É o que torna a sincronização idempotente. O servidor faz `INSERT ... ON CONFLICT
(id) DO UPDATE` pela chave que o aparelho escolheu, então reenviar o mesmo lote
não duplica nada, inclusive no caso que mais acontece: o servidor gravou e a
resposta se perdeu no caminho.

### Por que não PowerSync, ElectricSQL ou WatermelonDB

Essas bibliotecas resolvem sincronização offline-first prontas, e num produto
comercial seria irresponsável não considerá-las. Aqui elas foram descartadas de
propósito: o motor de sincronização é justamente o que este repositório
demonstra, e usar uma delas esvaziaria o projeto.

Em produção a escolha seria PowerSync ou Electric.

### Por que SQL na mão, sem JPA

O SQL é a parte que importa neste projeto, e um ORM esconderia exatamente o que
está sendo demonstrado. `JdbcClient` com o SQL visível no arquivo.

## Limitações conhecidas e intencionais

- **Usuário único, com token fixo.** Não é autenticação de verdade: é um token
  compartilhado, conferido num filtro, e no aplicativo ele fica embutido no
  bundle. Toda tabela já nasce com `user_id` e toda consulta já filtra por ele.
  Falta mais uma mudança para ter login: o catálogo tem id fixo, então a chave
  das tabelas precisa virar `(user_id, id)`.
- **Conflito se resolve por linha: vale a última versão que chegar ao servidor.**
  Dois aparelhos editando a mesma linha sem rede ficam com a versão de quem
  sincronizar por último. Para um usuário só, é o bastante.
  Dois aparelhos sem rede no mesmo treino criam duas sessões do dia, e a contagem
  de séries pode não bater depois de sincronizar. Se os dois põem o mesmo exercício
  no treino, o item fica repetido.
- **A foto do exercício fica só no aparelho.** Ela não sobe, e um celular novo
  volta a mostrar o desenho do catálogo.
- **Expo Go, não APK.** O aparelho carrega o código servido pelo Mac na mesma
  rede. Isso serve para desenvolver, não para levar o aplicativo à academia.

## O que vem depois

- APK autônomo, `Dockerfile` da API e Postgres gerenciado, para usar longe do Mac.
- Testes de integração com Testcontainers.
- Login, com JWT validado pelo Spring Boot.

## Créditos

Desenhos dos exercícios: Everkinetic, CC BY-SA 3.0. Detalhes em
[app/assets/exercicios/CREDITOS.md](app/assets/exercicios/CREDITOS.md).

## Licença

MIT. Ver [LICENSE](LICENSE).
