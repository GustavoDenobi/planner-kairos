-- Liberação gradual: opção de esconder do aluno, nas listagens, as partituras
-- cujas lições ainda não foram liberadas (em vez de mostrá-las com cadeado).
ALTER TABLE pieces
  ADD COLUMN gradual_release_hide_locked BOOLEAN NOT NULL DEFAULT false;
