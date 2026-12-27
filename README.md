# Fliperama do Sofá

Hub de party games em que a TV é o console e cada celular vira o controle do jogo.

## Estado atual — Fase 0

Fundação jogável para validar a base antes dos jogos:

- TV cria uma sala com código de 4 números e QR Code.
- Celular entra com nome, cor, símbolo e avatar.
- Sala persistente com votação no próximo jogo e botão “Estou pronto”.
- Reconexão pelo mesmo aparelho sem perder o lugar na sala.
- Medição de ping do celular e FPS real da TV.
- Modo “Testar controle”: volante por deslize, botões ou inclinação, com freio, item e turbo aparecendo na TV em tempo real.

## Como rodar

```bash
npm install
npm start
```

- TV: `http://localhost:3000/`
- Celular: abrir o QR Code mostrado na TV ou `http://localhost:3000/controle`

Para testar com TV e celular reais, o servidor precisa estar acessível na rede ou publicado. Publicação só com aprovação explícita de Elder.

## Plano aprovado

1. **Fase 0 — Fundação:** sala, QR Code, avatar, reconexão, latência e FPS.
2. **Fase 1 — Kart do Sofá:** primeira pessoa com tela dividida, bots e volante.
3. **Fase 2 — Jogos rápidos:** Quiz Geral, Stop Relâmpago e Desenha Aí.
4. **Fase 3 — Habilidade:** Mini Golfe e Boliche do Sofá.
5. **Fase 4 — Arena Explosiva:** personagens andando, monstros, poderes e arena encolhendo.
6. **Fase 5 — Campeonato e polimento:** pódio, sons, acessibilidade e modo leve.

Cada fase só avança depois de teste no aparelho real e aprovação de Elder.
