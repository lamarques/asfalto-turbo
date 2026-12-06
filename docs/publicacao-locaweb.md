# Publicação na hospedagem (FTPS)

O workflow **Deploy Locaweb** envia o jogo a cada atualização da `main`, ou manualmente em
*Actions → Deploy Locaweb → Run workflow*.

Em *Settings → Secrets and variables → Actions*:

| Tipo | Nome | Valor |
|---|---|---|
| Secret | `FTP_HOST` | servidor FTP informado pela hospedagem, sem `ftp://` |
| Secret | `FTP_USER` | usuário de FTP |
| Secret | `FTP_PASSWORD` | senha do FTP |
| Variable (opcional) | `FTP_DIR` | pasta de destino; padrão `public_html/asfaltoturbo` |

- `FTP_DIR` é relativo à pasta inicial do usuário. Se o usuário já entra direto na pasta do jogo, use `.`.
- Prefira um usuário de FTP que só acesse a pasta do jogo.
- A conexão exige TLS com certificado válido. Se falhar por certificado, use em `FTP_HOST` o nome que consta nele.
- Arquivos antigos de `assets/` não são apagados.
- Sem os três secrets, o workflow apenas avisa e não publica.
