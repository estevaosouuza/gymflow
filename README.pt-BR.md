[English](README.md) · **Português**

# Gym Flow

Aplicativo de treino com foco em uso local, pensado para celular e web, com execução de treinos, histórico, medidas corporais, biblioteca de exercícios, backup/importação de dados e empacotamento Android via Capacitor.

## Visão geral

O Gym Flow permite:

- Criar e organizar fichas de treino por dias da semana.
- Executar treino com checklist de exercícios, séries, descanso e controles de tempo.
- Salvar histórico completo de treinos com resumo (duração, exercícios concluídos e estimativa de calorias).
- Compartilhar arte/imagem de resumo do treino e do histórico.
- Registrar medidas corporais e acompanhar evolução.
- Gerenciar biblioteca de exercícios (com base inicial pré-carregada).
- Exportar/importar backup local em JSON (mesclar ou substituir).
- Rodar como PWA no navegador.
- Rodar como app Android com Capacitor.

## Stack do projeto

- React 19 + TypeScript
- Vite 8
- React Router DOM
- Dexie (IndexedDB)
- PWA com `vite-plugin-pwa`
- Capacitor 8 (Android)

## Pré-requisitos

Antes de começar, tenha instalado:

- Node.js (recomendado versão LTS atual)
- npm (geralmente já vem com Node)
- Git

Para Android (opcional):

- Android Studio
- SDK Android configurado
- JDK compatível com seu Gradle/Android Studio

## Instalação inicial

No terminal, dentro da pasta do projeto:

```bash
npm install
```

## Comandos npm

### Desenvolvimento Web

```bash
npm run dev
```

Inicia o servidor de desenvolvimento (Vite) com recarregamento automático.

### Build de produção

```bash
npm run build
```

Compila TypeScript e gera a pasta `dist`.

### Preview da build

```bash
npm run preview
```

Sobe um servidor local para testar a build gerada.

### Lint

```bash
npm run lint
```

Executa validações de lint no código.

### Fluxo Android (Capacitor)

```bash
npm run android:sync
```

Gera build web e sincroniza com o projeto Android.

```bash
npm run android:open
```

Abre o projeto Android no Android Studio.

```bash
npm run android:apk:debug
```

Gera APK de debug localmente (Windows, usando `gradlew.bat`).

## Como rodar o projeto (passo a passo)

### Opção 1: Rodar no navegador (mais rápido)

1. Instale dependências:

```bash
npm install
```

2. Inicie em modo desenvolvimento:

```bash
npm run dev
```

3. Abra a URL exibida no terminal (normalmente `http://localhost:5173`).

### Opção 2: Rodar no Android

1. Instale dependências:

```bash
npm install
```

2. Sincronize o projeto web com Android:

```bash
npm run android:sync
```

3. Abra no Android Studio:

```bash
npm run android:open
```

4. No Android Studio, execute em emulador/dispositivo.

## Dados e persistência

- Os dados do app são locais (IndexedDB via Dexie).
- Estruturas persistidas incluem perfil, fichas, dias, exercícios, histórico, medidas, biblioteca e configurações.
- Sessão ativa de treino também é persistida localmente para recuperação.

## Backup e importação

Pela tela de configurações:

- Exportar JSON: gera backup completo dos dados locais.
- Importar e mesclar: adiciona/atualiza dados sem limpar tudo.
- Importar e substituir: apaga dados locais e restaura do arquivo.

No Android, o compartilhamento/exportação usa plugins nativos (Filesystem e Share).

## Notificações, som e vibração

- Há suporte para pedir permissão de notificação.
- Alertas de treino podem usar som e vibração conforme configurações do usuário.
- No Android, usa APIs nativas do Capacitor quando disponível.

## PWA

O projeto está configurado como PWA e registra service worker automaticamente.

Recursos principais:

- Manifest do app configurado.
- Estratégia de atualização automática do service worker.
- Possibilidade de instalação no navegador compatível.

## Estrutura resumida

```text
src/
  components/
  contexts/
  data/
  db/
  hooks/
  pages/
  services/
  types/
  utils/
android/
public/
```

## Scripts disponíveis (resumo)

- `npm run dev`
- `npm run build`
- `npm run preview`
- `npm run lint`
- `npm run android:sync`
- `npm run android:open`
- `npm run android:apk:debug`

## Observações importantes

- Este projeto não depende de backend para funcionamento principal.
- Como os dados são locais, faça backup periódico via exportação JSON.
- Para publicar em loja, ajuste assinatura/release Android e metadados finais do app.

## Licença

Distribuído sob a [licença MIT](LICENSE).
