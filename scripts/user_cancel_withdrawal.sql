-- Cancelamento de saque pelo próprio cliente (já aplicado em produção).
-- Trava a linha, exige dono + status 'pending' e devolve o valor ao saldo real na mesma transação.
create or replace function public.user_cancel_withdrawal(p_id uuid, p_user_id uuid)
returns numeric
language plpgsql
security definer
set search_path to ''
as $function$
declare
  w public.withdrawals%rowtype;
  new_balance numeric;
begin
  select * into w from public.withdrawals where id = p_id and user_id = p_user_id for update;
  if not found then raise exception 'saque nao encontrado'; end if;
  if w.status <> 'pending' then raise exception 'somente saques pendentes podem ser cancelados'; end if;

  update public.user_balances
     set balance_real = balance_real + w.amount, updated_at = now()
   where user_id = w.user_id
   returning balance_real into new_balance;
  if not found then raise exception 'saldo do usuario nao encontrado'; end if;

  update public.withdrawals
     set status = 'cancelled', reviewed_at = now(), rejection_reason = 'Cancelado pelo cliente'
   where id = p_id;

  return new_balance;
end $function$;

revoke all on function public.user_cancel_withdrawal(uuid, uuid) from public, anon, authenticated;
grant execute on function public.user_cancel_withdrawal(uuid, uuid) to service_role;
