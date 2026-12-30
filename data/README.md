# Depoimentos (R-185)

`testimonials.json` fica vazio (`[]`) até haver depoimentos **reais**. Cada item:

```json
{ "name": "Nome", "role": "Profissão ou cidade (opcional)", "text": "O que a pessoa disse", "consent": true }
```

`consent: true` confirma que a pessoa autorizou a publicação do nome e do texto. Itens sem isso não aparecem. Com a lista vazia, a seção inteira fica oculta. Não inclua notas, estrelas ou contagem de usuários que não venham de dados reais.
