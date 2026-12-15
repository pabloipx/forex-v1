-- Origem da posição e limites de resultado do robô.
-- Na conta real, lock_manual_close impede o aluno de fechar antes do STOP GAIN ou STOP LOSS.

alter table public.futures_positions
  add column if not exists source text not null default 'manual',
  add column if not exists stop_gain_pct numeric(8, 3),
  add column if not exists stop_loss_pct numeric(8, 3),
  add column if not exists lock_manual_close boolean not null default false;

alter table public.futures_positions drop constraint if exists futures_positions_source_check;
alter table public.futures_positions
  add constraint futures_positions_source_check check (source in ('manual', 'robo', 'sistema'));
