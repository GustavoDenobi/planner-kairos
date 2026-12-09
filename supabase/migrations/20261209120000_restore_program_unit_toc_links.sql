-- Restaura a ligação de trechos da programação com o sumário da partitura.
--
-- Um bug na tela de programação do evento regravava os trechos sem
-- piece_file_toc_entry_id ao mudar status, notas ou ordem. Sobrava só o rótulo
-- (que a tela de trecho preenche apenas ao escolher uma lição do sumário), e
-- playlists geradas a partir do evento abriam na primeira página.
--
-- Religa cada trecho que ficou só com rótulo (sem sumário, atalho nem páginas)
-- quando o rótulo bate com exatamente uma entrada do sumário do mesmo arquivo,
-- sem duplicar uma entrada que o item da programação já tenha.

WITH candidates AS (
  SELECT
    u.id AS unit_id,
    u.program_item_id,
    u.sort_order,
    (
      SELECT e.id
      FROM piece_file_toc_entries e
      WHERE e.piece_file_id = u.piece_file_id
        AND btrim(e.label) = btrim(u.label)
    ) AS toc_entry_id
  FROM program_item_units u
  WHERE u.piece_file_toc_entry_id IS NULL
    AND u.navigation_shortcut_id IS NULL
    AND u.start_page IS NULL
    AND u.end_page IS NULL
    AND nullif(btrim(u.label), '') IS NOT NULL
    AND (
      SELECT count(*)
      FROM piece_file_toc_entries e
      WHERE e.piece_file_id = u.piece_file_id
        AND btrim(e.label) = btrim(u.label)
    ) = 1
),
ranked AS (
  SELECT
    c.*,
    row_number() OVER (
      PARTITION BY c.program_item_id, c.toc_entry_id
      ORDER BY c.sort_order, c.unit_id
    ) AS rn
  FROM candidates c
  WHERE NOT EXISTS (
    SELECT 1
    FROM program_item_units other
    WHERE other.program_item_id = c.program_item_id
      AND other.piece_file_toc_entry_id = c.toc_entry_id
  )
)
UPDATE program_item_units u
SET piece_file_toc_entry_id = r.toc_entry_id
FROM ranked r
WHERE u.id = r.unit_id
  AND r.rn = 1;
