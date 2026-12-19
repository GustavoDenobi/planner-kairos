-- Em 14/12/2026 o desenho de alguns símbolos passou a ser maior dentro da própria fonte
-- (BravuraText). As anotações gravadas antes disso cresceram junto. Aqui o tamanho delas é
-- dividido pelo mesmo fator, e a posição compensada, para voltarem a aparecer como foram feitas.
--
-- Só entram símbolos isolados, criados e alterados pela última vez antes da mudança. O UPDATE
-- renova updated_at (trigger), então rodar de novo não reduz duas vezes.
WITH factors (symbol, factor, ink_bottom) AS (
  VALUES
    (chr(58896), 2.5::numeric, 0::numeric),   -- E610 arco para baixo
    (chr(58898), 2.5, 0),                     -- E612 arco para cima
    (chr(58931), 2.5, 0),                     -- E633 pizz. de mão esquerda
    (chr(58530), 2.5, -0.4),                  -- E4A2 staccato
    (chr(58532), 2.0, -0.4),                  -- E4A4 tenuto
    (chr(58528), 2.2, -0.401),                -- E4A0 acento
    (chr(58560), 1.6, -0.398),                -- E4C0 fermata
    (chr(57415), 1.625, 0.022),               -- E047 segno
    (chr(57416), 1.15, 0.126)                 -- E048 coda
)
UPDATE piece_file_annotations AS a
SET geometry = a.geometry || jsonb_build_object(
  'fontSize', round((a.geometry->>'fontSize')::numeric / f.factor, 6),
  -- Mantém a base do desenho no lugar. A âncora é o topo do texto: 0.82 é a altura da linha
  -- "hanging" até a base, e 0.707 a proporção da página (A4), que o banco não guarda.
  'y', least(1, round(
    (a.geometry->>'y')::numeric
      + (0.82 + f.ink_bottom) * 0.707 * (a.geometry->>'fontSize')::numeric * (1 - 1 / f.factor),
    6))
)
FROM factors AS f
WHERE a.type = 'text'
  AND a.geometry->>'content' = f.symbol
  AND a.created_at < TIMESTAMPTZ '2026-12-14 00:00:00-03'
  AND a.updated_at < TIMESTAMPTZ '2026-12-14 00:00:00-03';
