# Publicar o Leitor Musical na Play Store

## 1. Criar a chave de envio (uma vez só)

A chave prova que as versões vêm de você. Guarde o arquivo e a senha em lugar seguro, com cópia fora do computador. **Nunca vão para o repositório** (o `.gitignore` já impede).

No PowerShell, na raiz do repositório. O comando pergunta a senha e os dados do certificado:

```powershell
& "$env:USERPROFILE\.jdks\jbr-21.0.11\bin\keytool.exe" -genkeypair -v -keystore "$env:USERPROFILE\leitor-musical-upload.jks" -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

Depois, crie `apps/leitor/android/keystore.properties`, com barras normais no caminho:

```properties
storeFile=C:/Users/SEU_USUARIO/leitor-musical-upload.jks
storePassword=SUA_SENHA
keyAlias=upload
keyPassword=SUA_SENHA
```

Na criação do app, aceite a Assinatura de apps do Google Play: o Google guarda a chave final, e esta serve só para o envio. Se você a perder, dá para pedir a troca.

## 2. Gerar o pacote

1. Aumente `version` em `apps/leitor/package.json`. A loja recusa versão repetida (a primeira é a 0.1.0).
2. Gere o pacote, na raiz:

```powershell
$env:JAVA_HOME="$env:USERPROFILE\.jdks\jbr-21.0.11"; $env:ANDROID_HOME="$env:LOCALAPPDATA\Android\Sdk"; npm run leitor:bundle
```

O arquivo sai em `apps/leitor/android/app/build/outputs/bundle/release/app-release.aab`.

## 3. Antes do primeiro envio

- [ ] Revisar `apps/leitor/src/legal/privacidade.md`. Se mudar, rode `npm run leitor:assets`.
- [ ] Publicar o site do Planner, para a página da política ficar no ar.
- [ ] Preencher a ficha com `ficha.md` e as imagens desta pasta.

## 4. Teste fechado

1. No Play Console, crie o app e preencha a ficha e o conteúdo do app.
2. Em **Teste fechado**, crie a faixa, adicione os e-mails dos testadores, envie o pacote e mande para análise.
3. Envie o link de participação aos testadores.

**Conta pessoal criada depois de 13/11/2023:** para pedir a publicação geral, a loja exige pelo menos 12 testadores inscritos por 14 dias seguidos. Quem sai e volta recomeça a contagem; convide alguns a mais. Contas de organização não têm essa exigência. Regra conferida em 20/12/2026: https://support.google.com/googleplay/android-developer/answer/14151465

## 5. Depois do teste

- A decisão sobre o que será premium fica para depois de ouvir os testadores. A sincronização, prevista como premium, ainda não existe.
- A partir de abril de 2027, a loja passa a exigir também 3 capturas em aparelho dobrável.
