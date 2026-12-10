# Atecedor: site + painel da loja

Site estático hospedado no **GitHub Pages**, com **painel administrativo** (`admin.html`) que grava as alterações direto no repositório. Não precisa de servidor, banco de dados pago nem mensalidade.

```
index.html               Design Editorial
classico.html            Design Clássico (os dois lidos do mesmo catálogo)
admin.html               Painel da loja (peças, fotos, preços, WhatsApp)
dados/catalogo.json      O "banco de dados": peças e dados da loja
dados/catalogo-offline.js  Cópia automática do catálogo (para abrir o site direto do PC)
img/pecas/               Fotos das peças (o painel envia e apaga aqui)
img/site/                Fotos fixas do site (seção "Sobre")
assets/                  CSS, JS e fontes
```

---

## 1. Subir o site para o GitHub (uma vez)

1. No GitHub (conta **vbw1510**), crie um repositório **público** chamado `atecedor-store`.
   *(O GitHub Pages gratuito exige repositório público. Não há nada secreto nos arquivos.)*
2. Envie **todo o conteúdo desta pasta** para o ramo `main`, incluindo o arquivo oculto `.nojekyll`.
   ```bash
   cd atecedor-store
   git init -b main
   git add .
   git commit -m "Site Atecedor"
   git remote add origin https://github.com/vbw1510/atecedor-store.git
   git push -u origin main
   ```
3. Em **Settings → Pages**, escolha *Deploy from a branch*, ramo `main`, pasta `/ (root)` e salve.
4. Em cerca de 1 minuto o site fica no ar em `https://vbw1510.github.io/atecedor-store/`.

> Para ver o site no PC antes de subir, basta abrir o `index.html` com dois cliques. Para testar o painel localmente, use um servidor: `python -m http.server` e acesse `http://localhost:8000/admin.html`.

---

## 2. Gerar a chave de acesso do painel

A chave é o que permite ao painel salvar alterações. Ela só vale para este repositório.

1. GitHub → foto do perfil → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Preencha:
   - **Token name:** `Painel Atecedor`
   - **Expiration:** escolha a validade (por exemplo, 1 ano) e anote a data
   - **Repository access:** *Only select repositories* → `atecedor-store`
   - **Permissions → Repository permissions → Contents:** **Read and write**
     *(o "Metadata: Read-only" entra sozinho; não marque mais nada)*
3. Clique em **Generate token** e copie a chave (começa com `github_pat_`).

---

## 3. Ativar o painel no celular da cliente

1. No celular dela, abra `https://…/admin.html` (o rodapé do site tem o link "Área da loja").
2. Cole a chave, deixe a cliente **criar a senha dela** e toque em **Ativar e entrar**.
3. Pronto: daí em diante ela só digita a senha.

Repita em cada aparelho que ela for usar. A mesma chave pode ser usada em vários aparelhos, e cada um pode ter a sua senha.

**Dica:** guarde a chave num gerenciador de senhas seu. Assim você reativa um aparelho sem precisar gerar outra.

---

## Como funciona a segurança

- **Só quem tem a chave consegue alterar o site.** O próprio GitHub recusa qualquer alteração sem ela. Ver o `admin.html` ou o código não dá acesso a nada.
- A chave fica **só no aparelho**, **criptografada com a senha** (PBKDF2 com 310 mil iterações + AES-256-GCM). A senha nunca é enviada para lugar nenhum.
- A chave tem permissão mínima: só mexe nos arquivos deste repositório.
- Errar a senha várias vezes aumenta o tempo de espera entre tentativas.
- O painel se **bloqueia sozinho** após 20 minutos sem uso.
- O site público limpa os textos do catálogo antes de exibir, como proteção extra.
- **Histórico completo:** cada alteração vira um commit. Se algo for apagado sem querer, dá para restaurar pelo histórico do GitHub.

### Senha
- **Trocar:** no painel, menu ⋮ → **Trocar senha**. Vale para aquele aparelho.
- **Esqueceu:** na tela de entrar, **Esqueci a senha → Desconectar este aparelho**, e ative de novo com a chave. Nenhuma peça é perdida.

### Celular perdido ou chave vencida
- **Perdeu o aparelho:** no GitHub, apague a chave em *Fine-grained tokens* e gere outra. A chave antiga para de funcionar na hora em qualquer aparelho.
- **Chave venceu:** o painel avisa. Gere uma nova (passo 2) e reative os aparelhos.

---

## O que a cliente faz no painel

- **Nova peça:** fotos da galeria ou da câmera (o painel reduz o tamanho antes de enviar), nome, cor, categoria, tamanho, preço, preço antigo, estado e descrição.
- **Editar** qualquer peça, trocar a foto de capa ou remover fotos.
- **Marcar vendida / Voltar à venda.**
- **Excluir** a peça (as fotos dela também são apagadas).
- **Aba Loja:** WhatsApp dos pedidos, Instagram, cidade e avisos do topo.

Depois de salvar, o site público atualiza em **cerca de 1 minuto**, que é o tempo do GitHub Pages publicar.

---

## Antes de entregar
- [ ] Trocar o WhatsApp de exemplo (`5513999999999`) pela aba **Loja** do painel
- [ ] Conferir preços, tamanhos e descrições (os atuais são exemplos)
- [ ] Confirmar a tabela de tamanhos (`guiaTamanhos` em `dados/catalogo.json`)
- [ ] Escolher o design final e remover o seletor "Design do site" do rodapé
- [ ] Domínio próprio: Settings → Pages → *Custom domain*
